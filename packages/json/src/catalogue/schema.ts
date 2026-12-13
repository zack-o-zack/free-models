import { z } from "zod";

export const CATALOGUE_SCHEMA_VERSION = 4 as const;

export type JsonValue =
  | boolean
  | null
  | number
  | string
  | JsonValue[]
  | { [key: string]: JsonValue };

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.boolean(),
    z.null(),
    z.number().finite(),
    z.string(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

export const jsonObjectSchema = z.record(z.string(), jsonValueSchema);
export const providerIdSchema = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const canonicalModelIdSchema = z
  .string()
  .regex(
    /^(?:[a-z0-9]+(?:[._-][a-z0-9]+)*\/[a-z0-9]+(?:[._-][a-z0-9]+)*|stealth:[a-z0-9]+(?:[._-][a-z0-9]+)*)$/,
  )
  .refine((id) => !id.startsWith("stealth/"), "Stealth canonical IDs must use stealth:<slug>");

export const limitsSchema = z
  .object({
    terms: z.array(z.string().trim().min(1)).min(1),
    funding: z.enum(["no_credits", "monthly_credits"]).optional(),
  })
  .strict();

export const connectionAuthSchema = z
  .object({
    env: z.array(z.string().min(1)).optional(),
  })
  .catchall(jsonValueSchema);

export const connectionProtocolSchema = z.string().min(1);

export const connectionSchema = z
  .object({
    base_url: z.string().min(1),
    protocol: connectionProtocolSchema,
    auth: connectionAuthSchema.optional(),
    endpoint: z.string().min(1).optional(),
    headers: z.record(z.string(), z.string()).optional(),
  })
  .catchall(jsonValueSchema);

export const complianceSchema = z
  .object({
    zdr: z.boolean(),
    no_training: z.boolean(),
    data_retention: z.boolean(),
    countries: z.array(z.string().min(1)),
    subprocessors: z.array(z.string().min(1)).optional(),
    description: z.string().min(1).optional(),
    edge: z.boolean().optional(),
    conditional: z.boolean().optional(),
  })
  .strict();

export const offerSchema = z
  .object({
    model_id: z.string().min(1),
    name: z.string().min(1),
    connection: connectionSchema,
    limits: limitsSchema,
    compliance: complianceSchema.optional(),
  })
  .strict();

export const providerDocSchema = z
  .object({
    models: z.string().url().optional(),
    overview: z.string().url().optional(),
    pricing: z.string().url().optional(),
    rate_limit: z.string().url().optional(),
  })
  .catchall(z.string().url());

export const providerAccessSourceSchema = z
  .object({
    url: z.string().url(),
    checked: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected a YYYY-MM-DD date"),
  })
  .strict();

/**
 * Reviewed terms for a provider's free offering. A field is present only when an
 * official source states it; a missing field means the term is not verified.
 */
export const providerAccessSchema = z
  .object({
    card_required: z.boolean().optional(),
    commercial_use: z.enum(["allowed", "non_commercial"]).optional(),
    sources: z.array(providerAccessSourceSchema).min(1),
  })
  .strict()
  .refine(
    (access) => access.card_required !== undefined || access.commercial_use !== undefined,
    "Provider access must state card_required or commercial_use",
  );

export const providerAccessFileSchema = z
  .object({
    providers: z.record(providerIdSchema, providerAccessSchema),
  })
  .strict();

export const providerSnapshotSchema = z
  .object({
    provider: providerIdSchema,
    name: z.string().min(1),
    doc: providerDocSchema,
    offers: z.array(offerSchema),
  })
  .strict();

export const canonicalModelSchema = z
  .object({
    id: canonicalModelIdSchema,
    name: z.string().trim().min(1),
  })
  .strict();

export const canonicalModelsSchema = z
  .object({
    models: z.array(canonicalModelSchema),
  })
  .strict();

export const canonicalMetadataEntrySchema = z
  .object({
    id: canonicalModelIdSchema,
    metadata: jsonObjectSchema,
  })
  .strict();

export const canonicalMetadataSchema = z
  .object({
    metadata: z.array(canonicalMetadataEntrySchema),
  })
  .strict();

export const providerMappingsSchema = z
  .object({
    provider: providerIdSchema,
    mappings: z.record(z.string().min(1), canonicalModelIdSchema),
  })
  .strict();

export const topicOverridesSchema = z
  .object({
    overrides: z.record(canonicalModelIdSchema, z.array(z.string().min(1))),
  })
  .strict();

export const unresolvedSchema = z
  .object({
    providers: z.record(providerIdSchema, z.array(z.string().min(1))),
  })
  .strict();

export const catalogueSchema = z
  .object({
    schema_version: z.literal(CATALOGUE_SCHEMA_VERSION),
    models: z.array(
      z
        .object({
          id: canonicalModelIdSchema,
          name: z.string().min(1),
          providers: z.record(
            providerIdSchema,
            z
              .object({
                name: z.string().min(1),
                doc: providerDocSchema,
                access: providerAccessSchema.optional(),
                offers: z.array(offerSchema),
              })
              .strict(),
          ),
        })
        .catchall(jsonValueSchema),
    ),
  })
  .strict();

export type Catalogue = z.infer<typeof catalogueSchema>;
export type CanonicalModel = z.infer<typeof canonicalModelSchema>;
export type CanonicalModels = z.infer<typeof canonicalModelsSchema>;
export type CanonicalMetadataEntry = z.infer<typeof canonicalMetadataEntrySchema>;
export type CanonicalMetadataFile = z.infer<typeof canonicalMetadataSchema>;
export type Compliance = z.infer<typeof complianceSchema>;
export type Connection = z.infer<typeof connectionSchema>;
export type ConnectionAuth = z.infer<typeof connectionAuthSchema>;
export type ConnectionProtocol = z.infer<typeof connectionProtocolSchema>;
export type DiscoveredOffer = z.infer<typeof offerSchema>;
export type OfferLimits = z.infer<typeof limitsSchema>;
export type ProviderAccess = z.infer<typeof providerAccessSchema>;
export type ProviderAccessFile = z.infer<typeof providerAccessFileSchema>;
export type ProviderDoc = z.infer<typeof providerDocSchema>;
export type ProviderMappings = z.infer<typeof providerMappingsSchema>;
export type ProviderSnapshot = z.infer<typeof providerSnapshotSchema>;
export type TopicOverrides = z.infer<typeof topicOverridesSchema>;
export type Unresolved = z.infer<typeof unresolvedSchema>;
