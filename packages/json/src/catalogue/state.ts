import type { ActiveCanonicalModel } from "../metadata/provider.ts";
import type { ModelProvider } from "../providers/provider.ts";
import type { CataloguePaths } from "./files.ts";
import { compareStrings, readValidatedJson } from "./files.ts";
import {
  type CanonicalMetadataFile,
  type CanonicalModels,
  canonicalMetadataSchema,
  canonicalModelsSchema,
  type ProviderAccess,
  type ProviderAccessFile,
  type ProviderMappings,
  type ProviderSnapshot,
  providerAccessFileSchema,
  providerMappingsSchema,
  providerSnapshotSchema,
  type TopicOverrides,
  topicOverridesSchema,
  type Unresolved,
} from "./schema.ts";
import { MODEL_TOPIC_SLUGS } from "./topics.ts";

export interface CatalogueState {
  readonly canonicalModels: CanonicalModels;
  readonly metadata: CanonicalMetadataFile;
  readonly mappings: ReadonlyMap<string, ProviderMappings>;
  readonly snapshots: ReadonlyMap<string, ProviderSnapshot>;
  /** Curated topic lists that replace the rule result, keyed by canonical model ID. */
  readonly topicOverrides?: ReadonlyMap<string, readonly string[]>;
  /** Reviewed free-offering terms, keyed by provider ID. */
  readonly providerAccess?: ReadonlyMap<string, ProviderAccess>;
}

export interface ResolvedCatalogueOffer {
  readonly canonicalId: string;
  readonly provider: string;
  readonly offer: ProviderSnapshot["offers"][number];
}

export async function loadCatalogueState(
  paths: CataloguePaths,
  providers: readonly ModelProvider[],
  snapshotOverrides: ReadonlyMap<string, ProviderSnapshot> = new Map(),
): Promise<CatalogueState> {
  validateProviderRegistry(providers);

  const canonicalModels = await readValidatedJson(
    paths.canonicalModels,
    canonicalModelsSchema,
    "Canonical model registry",
  );
  validateUniqueCanonicalModels(canonicalModels);

  const metadataFile = Bun.file(paths.canonicalMetadata);
  const metadata: CanonicalMetadataFile = (await metadataFile.exists())
    ? await readValidatedJson(
        paths.canonicalMetadata,
        canonicalMetadataSchema,
        "Canonical metadata",
      )
    : { metadata: [] };
  validateUniqueMetadataEntries(metadata);

  const topicsFile = Bun.file(paths.topics);
  const topics: TopicOverrides = (await topicsFile.exists())
    ? await readValidatedJson(paths.topics, topicOverridesSchema, "Topic overrides")
    : { overrides: {} };
  validateTopicOverrides(topics, canonicalModels);
  const topicOverrides = new Map(Object.entries(topics.overrides));

  const providerAccessFile = Bun.file(paths.providerAccess);
  const access: ProviderAccessFile = (await providerAccessFile.exists())
    ? await readValidatedJson(paths.providerAccess, providerAccessFileSchema, "Provider access")
    : { providers: {} };
  validateProviderAccess(access, providers);
  const providerAccess = new Map(Object.entries(access.providers));

  const mappings = new Map<string, ProviderMappings>();
  const snapshots = new Map<string, ProviderSnapshot>();

  for (const provider of [...providers].sort((left, right) => compareStrings(left.id, right.id))) {
    const snapshot =
      snapshotOverrides.get(provider.id) ??
      (await readValidatedJson(
        paths.snapshot(provider.id),
        providerSnapshotSchema,
        `Snapshot for provider ${provider.id}`,
      ));
    validateSnapshot(provider.id, snapshot);
    snapshots.set(provider.id, snapshot);

    const mappingPath = paths.mapping(provider.id);
    const mappingFile = Bun.file(mappingPath);
    const mapping = (await mappingFile.exists())
      ? await readValidatedJson(
          mappingPath,
          providerMappingsSchema,
          `Mappings for provider ${provider.id}`,
        )
      : { provider: provider.id, mappings: {} };
    validateMappings(provider.id, mapping, canonicalModels);
    mappings.set(provider.id, mapping);
  }

  return { canonicalModels, metadata, mappings, snapshots, topicOverrides, providerAccess };
}

export function computeUnresolved(state: CatalogueState): Unresolved {
  const providers: Record<string, string[]> = {};

  for (const [providerId, snapshot] of [...state.snapshots].sort(([left], [right]) =>
    compareStrings(left, right),
  )) {
    const mappings = state.mappings.get(providerId)?.mappings ?? {};
    const unresolvedModelIds = snapshot.offers
      .map((offer) => offer.model_id)
      .filter((modelId) => mappings[modelId] === undefined)
      .sort(compareStrings);

    if (unresolvedModelIds.length > 0) {
      providers[providerId] = unresolvedModelIds;
    }
  }

  return { providers };
}

export function countUnresolved(unresolved: Unresolved): number {
  return Object.values(unresolved.providers).reduce(
    (total, modelIds) => total + modelIds.length,
    0,
  );
}

export function activeCanonicalModels(state: CatalogueState): readonly ActiveCanonicalModel[] {
  const canonicalById = new Map(state.canonicalModels.models.map((model) => [model.id, model]));
  const offersByCanonicalId = new Map<string, ActiveCanonicalModel["offers"][number][]>();

  for (const { canonicalId, provider, offer } of resolvedCatalogueOffers(state)) {
    const resolvedOffers = offersByCanonicalId.get(canonicalId) ?? [];
    resolvedOffers.push({ provider, offer });
    offersByCanonicalId.set(canonicalId, resolvedOffers);
  }

  return [...offersByCanonicalId]
    .sort(([left], [right]) => compareStrings(left, right))
    .map(([canonicalId, offers]) => {
      const model = canonicalById.get(canonicalId);
      if (!model) {
        throw new Error(`Cannot enrich unknown canonical model ${canonicalId}`);
      }
      return {
        model,
        offers: offers.sort((left, right) => {
          const providerOrder = compareStrings(left.provider, right.provider);
          return providerOrder !== 0
            ? providerOrder
            : compareStrings(left.offer.model_id, right.offer.model_id);
        }),
      };
    });
}

export function resolvedCatalogueOffers(state: CatalogueState): readonly ResolvedCatalogueOffer[] {
  const resolvedOffers: ResolvedCatalogueOffer[] = [];

  for (const [providerId, snapshot] of [...state.snapshots].sort(([left], [right]) =>
    compareStrings(left, right),
  )) {
    const mappings = state.mappings.get(providerId)?.mappings ?? {};
    for (const offer of snapshot.offers) {
      const canonicalId = mappings[offer.model_id];
      if (!canonicalId) {
        throw new Error(`Cannot resolve offer ${providerId}/${offer.model_id}`);
      }
      resolvedOffers.push({ canonicalId, provider: providerId, offer });
    }
  }

  return resolvedOffers.sort((left, right) => {
    const providerOrder = compareStrings(left.provider, right.provider);
    return providerOrder !== 0
      ? providerOrder
      : compareStrings(left.offer.model_id, right.offer.model_id);
  });
}

function validateProviderRegistry(providers: readonly ModelProvider[]): void {
  const ids = new Set<string>();
  for (const provider of providers) {
    if (ids.has(provider.id)) {
      throw new Error(`Duplicate provider ID in registry: ${provider.id}`);
    }
    ids.add(provider.id);
  }
}

function validateUniqueCanonicalModels(canonicalModels: CanonicalModels): void {
  const ids = new Set<string>();
  for (const model of canonicalModels.models) {
    if (ids.has(model.id)) {
      throw new Error(`Duplicate canonical model ID: ${model.id}`);
    }
    ids.add(model.id);
  }
}

export function metadataById(
  metadata: CanonicalMetadataFile,
): ReadonlyMap<string, Readonly<Record<string, import("./schema.ts").JsonValue>>> {
  return new Map(metadata.metadata.map((entry) => [entry.id, entry.metadata]));
}

function validateProviderAccess(
  access: ProviderAccessFile,
  providers: readonly ModelProvider[],
): void {
  const providerIds = new Set(providers.map(({ id }) => id));
  for (const [providerId, entry] of Object.entries(access.providers)) {
    if (!providerIds.has(providerId)) {
      throw new Error(`Provider access references unknown provider ${providerId}`);
    }
    const urls = entry.sources.map(({ url }) => url);
    if (new Set(urls).size !== urls.length) {
      throw new Error(`Provider access for ${providerId} repeats a source URL`);
    }
  }
}

function validateTopicOverrides(topics: TopicOverrides, canonicalModels: CanonicalModels): void {
  const canonicalIds = new Set(canonicalModels.models.map(({ id }) => id));
  for (const [canonicalId, slugs] of Object.entries(topics.overrides)) {
    if (!canonicalIds.has(canonicalId)) {
      throw new Error(`Topic overrides reference unknown canonical model ${canonicalId}`);
    }
    for (const slug of slugs) {
      if (!MODEL_TOPIC_SLUGS.has(slug)) {
        throw new Error(`Topic overrides for ${canonicalId} use unknown topic ${slug}`);
      }
    }
    if (new Set(slugs).size !== slugs.length) {
      throw new Error(`Topic overrides for ${canonicalId} repeat a topic`);
    }
  }
}

function validateUniqueMetadataEntries(metadata: CanonicalMetadataFile): void {
  const ids = new Set<string>();
  for (const entry of metadata.metadata) {
    if (ids.has(entry.id)) {
      throw new Error(`Duplicate canonical metadata ID: ${entry.id}`);
    }
    ids.add(entry.id);
  }
}

function validateSnapshot(providerId: string, snapshot: ProviderSnapshot): void {
  if (snapshot.provider !== providerId) {
    throw new Error(
      `Snapshot provider mismatch: expected ${providerId}, received ${snapshot.provider}`,
    );
  }

  const modelIds = new Set<string>();
  for (const offer of snapshot.offers) {
    if (modelIds.has(offer.model_id)) {
      throw new Error(`Duplicate provider model ID for ${providerId}: ${offer.model_id}`);
    }
    modelIds.add(offer.model_id);
  }
}

function validateMappings(
  providerId: string,
  mappings: ProviderMappings,
  canonicalModels: CanonicalModels,
): void {
  if (mappings.provider !== providerId) {
    throw new Error(
      `Mapping provider mismatch: expected ${providerId}, received ${mappings.provider}`,
    );
  }

  const canonicalIds = new Set(canonicalModels.models.map((model) => model.id));
  for (const [providerModelId, canonicalModelId] of Object.entries(mappings.mappings)) {
    if (!canonicalIds.has(canonicalModelId)) {
      throw new Error(
        `Mapping ${providerId}/${providerModelId} targets unknown canonical model ${canonicalModelId}`,
      );
    }
  }
}
