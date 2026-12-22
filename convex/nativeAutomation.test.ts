import { convexTest } from "convex-test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function setup() {
  const t = convexTest(schema, modules);
  const { loanId, idempotencyKey } = await t.run(async (ctx) => {
    const lenderId = await ctx.db.insert("users", {
      tokenIdentifier: "test|lender",
      clerkUserId: "lender",
      name: "Lender",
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
      ownerId: lenderId,
      name: "Drill",
      category: "power-tools",
      condition: "good",
      description: "Cordless drill",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const loanId = await ctx.db.insert("loanRequests", {
      toolId,
      borrowerId,
      lenderId,
      startDate: Date.now() - 2 * 86_400_000,
      endDate: Date.now() - 86_400_000,
      status: "approved",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    const idempotencyKey = `${loanId}:request-approved:1`;
    await ctx.db.insert("automationActivity", {
      loanId,
      type: "status-notification",
      status: "queued",
      idempotencyKey,
      occurredAt: Date.now(),
      detail: "Notification queued",
    });
    return { loanId, idempotencyKey };
  });
  return { t, loanId, idempotencyKey };
}

describe("native Convex automation", () => {
  it("claims a notification once and records explicit mock delivery", async () => {
    const { t, loanId, idempotencyKey } = await setup();
    await t.action(internal.automation.sendRequestNotification, {
      loanId,
      idempotencyKey,
      eventType: "request-approved",
    });
    await t.action(internal.automation.sendRequestNotification, {
      loanId,
      idempotencyKey,
      eventType: "request-approved",
    });
    const activity = await t.run((ctx) => ctx.db.query("automationActivity").first());
    expect(activity?.status).toBe("sent");
    expect(activity?.detail).toContain("Mock notification");
    expect(activity?.attemptCount).toBe(1);
  });

  it("permits one concurrent notification claim and rejects stale completion", async () => {
    const { t, loanId, idempotencyKey } = await setup();
    const claims = await Promise.all(
      ["one", "two"].map((attemptId) =>
        t.mutation(internal.nativeAutomation.claimNotification, {
          loanId,
          idempotencyKey,
          attemptId,
        }),
      ),
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
    const winner = claims[0] ? "one" : "two";
    expect(
      await t.mutation(internal.nativeAutomation.finishNotification, {
        loanId,
        idempotencyKey,
        attemptId: winner === "one" ? "two" : "one",
        eventType: "request-approved",
        status: "sent",
        detail: "Stale",
        retryable: false,
      }),
    ).toBe(false);
    expect(
      await t.mutation(internal.nativeAutomation.finishNotification, {
        loanId,
        idempotencyKey,
        attemptId: winner,
        eventType: "request-approved",
        status: "failed",
        detail: "HTTP 503",
        retryable: true,
      }),
    ).toBe(true);
    expect(
      await t.mutation(internal.nativeAutomation.claimNotification, {
        loanId,
        idempotencyKey,
        attemptId: "retry",
      }),
    ).toBe(true);
  });

  it("sends one reminder per overdue loan and blocks same-day duplicates", async () => {
    const { t, loanId } = await setup();
    const day = new Date().toISOString().slice(0, 10);
    await t.action(internal.nativeAutomation.deliverReminder, { loanId, day });
    await t.action(internal.nativeAutomation.deliverReminder, { loanId, day });
    const rows = await t.run((ctx) => ctx.db.query("automationActivity").collect());
    const reminders = rows.filter((row) => row.type === "overdue-reminder");
    expect(reminders).toHaveLength(1);
    expect(reminders[0]?.status).toBe("sent");
    expect(reminders[0]?.detail).toContain("Mock notification");
  });

  it("records confirmed email failure and permits a safe reminder retry", async () => {
    vi.stubEnv("EMAIL_DELIVERY_MODE", "resend");
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("EMAIL_FROM", "LendLoop <notifications@example.com>");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    const { t, loanId } = await setup();
    const day = new Date().toISOString().slice(0, 10);
    await t.action(internal.nativeAutomation.deliverReminder, { loanId, day });
    const key = `overdue:${loanId}:${day}`;
    const activity = await t.run((ctx) =>
      ctx.db
        .query("automationActivity")
        .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", key))
        .unique(),
    );
    expect(activity?.status).toBe("failed");
    expect(activity?.attemptCount).toBe(1);
    expect(
      await t.mutation(internal.automation.claimReminder, {
        loanId,
        idempotencyKey: key,
        attemptId: "retry",
      }),
    ).toMatchObject({ claimed: true, attemptCount: 2 });
  });

  it("skips a loan returned after the daily scan", async () => {
    const { t, loanId } = await setup();
    await t.run((ctx) => ctx.db.patch(loanId, { status: "returned" }));
    await t.action(internal.nativeAutomation.deliverReminder, {
      loanId,
      day: new Date().toISOString().slice(0, 10),
    });
    const rows = await t.run((ctx) => ctx.db.query("automationActivity").collect());
    expect(rows.filter((row) => row.type === "overdue-reminder")).toHaveLength(0);
  });

  it("pages overdue loans without skipping any records", async () => {
    const { t } = await setup();
    await t.run(async (ctx) => {
      const existing = await ctx.db.query("loanRequests").first();
      if (!existing) throw new Error("Missing test loan");
      await ctx.db.insert("loanRequests", {
        toolId: existing.toolId,
        borrowerId: existing.borrowerId,
        lenderId: existing.lenderId,
        startDate: existing.startDate,
        endDate: existing.endDate,
        status: "approved",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
    });
    const page = await t.query(internal.nativeAutomation.overduePage, {
      cursor: null,
      now: Date.now(),
    });
    expect(page.loanIds).toHaveLength(2);
    expect(page.isDone).toBe(true);
    const day = new Date().toISOString().slice(0, 10);
    await Promise.all(
      page.loanIds.map((loanId) =>
        t.action(internal.nativeAutomation.deliverReminder, { loanId, day }),
      ),
    );
    const reminders = await t.run((ctx) =>
      ctx.db.query("automationActivity").withIndex("by_idempotency_key").collect(),
    );
    expect(reminders.filter((activity) => activity.type === "overdue-reminder")).toHaveLength(2);
  });
});
