import { describe, expect, test } from "bun:test";
import { topicHashtag, topicLabel, visibleTopics } from "@/lib/model-topics";

describe("model topics", () => {
  test("uses reader-facing labels", () => {
    expect(topicLabel("programming")).toBe("Coding");
    expect(topicLabel("creative_writing")).toBe("Creative writing");
    expect(topicLabel("agents")).toBe("Agents");
  });

  test("builds compact hashtags", () => {
    expect(topicHashtag("programming")).toBe("#coding");
    expect(topicHashtag("customer_support")).toBe("#customer_support");
    expect(topicHashtag("creative-writing")).toBe("#creative_writing");
  });

  test("dedupes and caps visible topics", () => {
    expect(visibleTopics(["agents", "programming", "agents", "math", "science"], 3)).toEqual({
      shown: ["agents", "programming", "math"],
      hidden: 1,
    });
    expect(visibleTopics([], 3)).toEqual({ shown: [], hidden: 0 });
  });
});
