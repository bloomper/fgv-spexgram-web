import { describe, expect, it } from "vitest";
import { META_DESCRIPTION_LENGTH, metaText } from "@/utils/meta";

describe("metaText", () => {
  it("keeps short texts and collapses whitespace", () => {
    expect(metaText("  Premiären\n på  Chalmers ")).toBe("Premiären på Chalmers");
    expect(metaText("   ")).toBeUndefined();
    expect(metaText(null)).toBeUndefined();
  });

  it("cuts long texts at a word with an ellipsis", () => {
    const long = "Föreställning, repetition och fest. ".repeat(10);
    const text = metaText(long)!;

    expect(text.length).toBeLessThanOrEqual(META_DESCRIPTION_LENGTH);
    expect(text.endsWith("…")).toBe(true);
    expect(text).not.toMatch(/[ ,.]…$/);
    expect(long.startsWith(text.slice(0, -1))).toBe(true);
  });

  it("cuts a text without spaces anywhere", () => {
    expect(metaText("x".repeat(200), 20)).toBe(`${"x".repeat(19)}…`);
  });
});
