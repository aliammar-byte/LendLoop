import { ConvexError } from "convex/values";
import { describe, expect, it } from "vitest";
import { mutationErrorMessage } from "./mutationError";

describe("mutationErrorMessage", () => {
  it("shows recognized validation errors", () => {
    expect(
      mutationErrorMessage(
        new ConvexError({ code: "CONFLICT", message: "This tool is already reserved." }),
        "Try again.",
      ),
    ).toBe("This tool is already reserved.");
  });

  it("does not show raw backend or unexpected errors", () => {
    expect(mutationErrorMessage(new Error("internal trace"), "Try again.")).toBe("Try again.");
    expect(
      mutationErrorMessage(
        new ConvexError({ code: "INTERNAL", message: "database detail" }),
        "Try again.",
      ),
    ).toBe("Try again.");
  });
});
