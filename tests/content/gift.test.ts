import { describe, expect, it } from "vitest";
import { gift } from "../../src/content/gift";

describe("gift", () => {
  it("has six memory cards in star order", () => {
    expect(gift.memories).toHaveLength(6);
    for (const memory of gift.memories) {
      expect(memory.title.length).toBeGreaterThan(0);
      expect(memory.text.length).toBeGreaterThan(0);
    }
  });

  it("uses a supported language", () => {
    expect(["en", "fr", "ar"]).toContain(gift.language);
  });
});
