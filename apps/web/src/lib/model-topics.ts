const topicLabels: Record<string, string> = {
  programming: "Coding",
};

/** Reader-facing name for a catalogue topic, e.g. `creative_writing` becomes "Creative writing". */
export function topicLabel(topic: string): string {
  const label = topicLabels[topic] ?? topic.replace(/[_-]+/g, " ").trim();
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Hashtag for a catalogue topic, words split by `_`, e.g. `creative_writing` stays "#creative_writing". */
export function topicHashtag(topic: string): string {
  return `#${topicLabel(topic).toLowerCase().replace(/\s+/g, "_")}`;
}

/** Unique topics in catalogue order, capped for tight layouts. */
export function visibleTopics(
  topics: readonly string[],
  limit: number,
): { shown: string[]; hidden: number } {
  const unique = [...new Set(topics)];
  return { shown: unique.slice(0, limit), hidden: Math.max(0, unique.length - limit) };
}
