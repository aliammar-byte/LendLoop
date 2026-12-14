import { describe, expect, it } from "vitest";
import { isFreshTimestamp, signPayload, signatureMessage, verifySignature } from "./signatures";

describe("automation signatures", () => {
  it("signs and verifies the canonical request", async () => {
    const message = signatureMessage("100", "post", "/automation/reminders", '{"ok":true}');
    const signature = await signPayload("a-secure-test-secret", message);
    await expect(verifySignature("a-secure-test-secret", message, signature)).resolves.toBe(true);
    await expect(verifySignature("wrong-secret", message, signature)).resolves.toBe(false);
  });

  it("rejects stale timestamps", () => {
    expect(isFreshTimestamp("1000", 301_001)).toBe(false);
    expect(isFreshTimestamp("1000", 301_000)).toBe(true);
  });
});
