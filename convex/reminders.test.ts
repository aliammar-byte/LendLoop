import { convexTest } from "convex-test";
import { describe, expect, it } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);

async function setup() {
  const t = convexTest(schema, modules);
  const loanIds = await t.run(async (ctx) => {
    const ownerId = await ctx.db.insert("users", {
      tokenIdentifier: "test|owner",
      clerkUserId: "owner",
      name: "Owner",
      role: "user",
      trustedLender: false,
      updatedAt: Date.now(),
    });
    const borrowerId = await ctx.db.insert("users", {
      tokenIdentifier: "test|borrower",
      clerkUserId: "borrower",
      name: "Borrower",
      email: "borrower@example.com",
      role: "user",
      trustedLender: false,
      updatedAt: Date.now(),
    });
    const toolId = await ctx.db.insert("tools", {
      ownerId,
      name: "Drill",
      category: "power-tools",
      condition: "good",
      description: "Cordless drill with battery",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return Promise.all(
      [0, 1].map(() =>
        ctx.db.insert("loanRequests", {
          toolId,
          borrowerId,
          lenderId: ownerId,
          startDate: Date.now() - 172_800_000,
          endDate: Date.now() - 86_400_000,
          status: "approved",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        }),
      ),
    );
  });
  return { t, loanIds };
}

describe("overdue reminder claims", () => {
  it("allows only one concurrent delivery and blocks duplicate executions", async () => {
    const { t, loanIds } = await setup();
    const loanId = loanIds[0]!;
    const idempotencyKey = `overdue:${loanId}:2026-12-21`;
    const results = await Promise.all(
      ["first", "second"].map((attemptId) =>
        t.mutation(internal.automation.claimReminder, { loanId, idempotencyKey, attemptId }),
      ),
    );
    expect(results.filter((result) => result.claimed)).toHaveLength(1);
    expect(results.find((result) => result.claimed)?.borrowerEmail).toBe("borrower@example.com");
    const winner = results[0]!.claimed ? "first" : "second";
    expect(
      await t.mutation(internal.automation.recordReminder, {
        loanId,
        idempotencyKey,
        attemptId: winner,
        deliveryStatus: "sent",
        detail: "Delivered",
      }),
    ).toEqual({ updated: true, status: "sent" });
    expect(
      (
        await t.mutation(internal.automation.claimReminder, {
          loanId,
          idempotencyKey,
          attemptId: "third",
        })
      ).claimed,
    ).toBe(false);
    expect(
      await t.mutation(internal.automation.recordReminder, {
        loanId,
        idempotencyKey,
        attemptId: winner,
        deliveryStatus: "sent",
        detail: "Delivered",
      }),
    ).toEqual({ updated: false, status: "sent" });
    const rows = await t.run((ctx) => ctx.db.query("automationActivity").collect());
    expect(rows).toHaveLength(1);
  });

  it("claims each overdue loan independently", async () => {
    const { t, loanIds } = await setup();
    const results = await Promise.all(
      loanIds.map((loanId, index) =>
        t.mutation(internal.automation.claimReminder, {
          loanId,
          idempotencyKey: `overdue:${loanId}:2026-12-21`,
          attemptId: `attempt-${index}`,
        }),
      ),
    );
    expect(results.map((result) => result.claimed)).toEqual([true, true]);
    expect(await t.run((ctx) => ctx.db.query("automationActivity").collect())).toHaveLength(2);
  });

  it("retries a confirmed failure while rejecting stale attempts", async () => {
    const { t, loanIds } = await setup();
    const loanId = loanIds[0]!;
    const idempotencyKey = `overdue:${loanId}:2026-12-21`;
    await t.mutation(internal.automation.claimReminder, {
      loanId,
      idempotencyKey,
      attemptId: "failed",
    });
    expect(
      await t.mutation(internal.automation.recordReminder, {
        loanId,
        idempotencyKey,
        attemptId: "failed",
        deliveryStatus: "failed",
        detail: "Delivery failed",
      }),
    ).toEqual({ updated: true, status: "failed" });
    expect(
      (
        await t.mutation(internal.automation.claimReminder, {
          loanId,
          idempotencyKey,
          attemptId: "retry",
        })
      ).claimed,
    ).toBe(true);
    expect(
      await t.mutation(internal.automation.recordReminder, {
        loanId,
        idempotencyKey,
        attemptId: "failed",
        deliveryStatus: "sent",
        detail: "Stale",
      }),
    ).toEqual({ updated: false, status: "queued" });
    expect(
      await t.mutation(internal.automation.recordReminder, {
        loanId,
        idempotencyKey,
        attemptId: "retry",
        deliveryStatus: "sent",
        detail: "Delivered",
      }),
    ).toEqual({ updated: true, status: "sent" });
  });
});
