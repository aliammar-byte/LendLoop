import { describe, expect, it } from "vitest";
import { cleanText, rangesOverlap, validateDateRange } from "./validation";

describe("loan validation", () => {
  it("detects inclusive date overlap", () => {
    expect(rangesOverlap(1, 3, 3, 5)).toBe(true);
    expect(rangesOverlap(1, 2, 3, 5)).toBe(false);
  });

  it("accepts a valid date range", () => {
    const now = Date.UTC(2026, 0, 1);
    expect(() => validateDateRange(now, now + 86_400_000, now)).not.toThrow();
  });

  it("normalizes user text", () => {
    expect(cleanText("  Cordless   drill  ", "Name", 2, 80)).toBe("Cordless drill");
  });
});
