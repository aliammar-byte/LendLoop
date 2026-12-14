import { describe, expect, it } from "vitest";
import { categoryLabel, conditionLabel, formatRelativeDate } from "./labels";

describe("display labels", () => {
  it("turns stored values into readable labels", () => {
    expect(categoryLabel("power-tools")).toBe("Power Tools");
    expect(conditionLabel("like-new")).toBe("Like New");
  });

  it("formats relative activity dates", () => {
    const now = Date.UTC(2026, 0, 10);
    expect(formatRelativeDate(now - 2 * 86_400_000, now)).toBe("2 days ago");
  });
});
