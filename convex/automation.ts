import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { signPayload, signatureMessage } from "./lib/signatures";
import { automationProvider } from "./lib/automationProvider";

const eventTypeValidator = v.union(
  v.literal("request-created"),
  v.literal("request-approved"),
  v.literal("request-declined"),
  v.literal("request-returned"),
);

export const notificationPayload = internalQuery({
  args: { loanId: v.id("loanRequests"), eventType: eventTypeValidator },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan) return null;
    const [tool, borrower, lender] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId),
      ctx.db.get(loan.lenderId),
    ]);
    if (!tool || !borrower || !lender) return null;
    const recipient =
      args.eventType === "request-created" || args.eventType === "request-returned"
        ? lender
        : borrower;
    const eventStatus = args.eventType.replace("request-", "");
    return {
      eventType: args.eventType,
      recipient: { userId: recipient.clerkUserId, name: recipient.name, email: recipient.email },
      tool: { name: tool.name },
      request: { startDate: loan.startDate, endDate: loan.endDate, status: eventStatus },
    };
  },
});

export const setActivityStatus = internalMutation({
  args: {
    idempotencyKey: v.string(),
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.string(),
  },
  handler: async (ctx, args) => {
    const activity = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (queryBuilder) =>
        queryBuilder.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (activity) {
      await ctx.db.patch(activity._id, {
        status: args.status,
        detail: args.detail.slice(0, 200),
        occurredAt: Date.now(),
      });
    }
  },
});

export const sendRequestNotification = internalAction({
  args: {
    loanId: v.id("loanRequests"),
    idempotencyKey: v.string(),
    eventType: eventTypeValidator,
  },
  handler: async (ctx, args) => {
    const { internal } = await import("./_generated/api");
    if (automationProvider() !== "n8n") {
      await ctx.runAction(internal.nativeAutomation.deliverRequest, args);
      return;
    }
    const payload = await ctx.runQuery(internal.automation.notificationPayload, {
      loanId: args.loanId,
      eventType: args.eventType,
    });
    if (!payload) throw new Error("Notification data is no longer available.");
    const url = process.env.N8N_REQUEST_WEBHOOK_URL;
    const secret = process.env.AUTOMATION_HMAC_SECRET;
    if (!url || !secret || secret.length < 32) {
      throw new Error("Automation webhook configuration is missing or too short.");
    }

    const body = JSON.stringify({ idempotencyKey: args.idempotencyKey, ...payload });
    const endpoint = new URL(url);
    let lastError = "Unknown webhook failure";
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const timestamp = Date.now().toString();
      const signature = await signPayload(
        secret,
        signatureMessage(timestamp, "POST", endpoint.pathname, body),
      );
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-lendloop-timestamp": timestamp,
            "x-lendloop-signature": signature,
          },
          body,
        });
        if (!response.ok) throw new Error(`Webhook returned HTTP ${response.status}.`);
        await ctx.runMutation(internal.automation.setActivityStatus, {
          idempotencyKey: args.idempotencyKey,
          status: "sent",
          detail: "Notification accepted by automation workflow",
        });
        return;
      } catch (error) {
        lastError = error instanceof Error ? error.message : "Unknown webhook failure";
        if (attempt < 3) await new Promise((resolve) => setTimeout(resolve, attempt * 500));
      }
    }
    await ctx.runMutation(internal.automation.setActivityStatus, {
      idempotencyKey: args.idempotencyKey,
      status: "failed",
      detail: lastError,
    });
    throw new Error(lastError);
  },
});

export const overdueLoans = internalQuery({
  args: { now: v.number() },
  handler: async (ctx, args) => {
    const loans = await ctx.db
      .query("loanRequests")
      .withIndex("by_status_end_date", (queryBuilder) =>
        queryBuilder.eq("status", "approved").lt("endDate", args.now),
      )
      .collect();
    return Promise.all(
      loans.map(async (loan) => {
        const [tool, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
        ]);
        return {
          loanId: loan._id,
          dueAt: loan.endDate,
          toolName: tool?.name ?? "Borrowed tool",
          borrower: {
            userId: borrower?.clerkUserId ?? "unknown",
            name: borrower?.name ?? "Neighbor",
            email: borrower?.email,
          },
        };
      }),
    );
  },
});

export const claimReminder = internalMutation({
  args: {
    loanId: v.string(),
    idempotencyKey: v.string(),
    attemptId: v.string(),
    skipInactive: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loanRequests", args.loanId);
    if (!loanId) throw new Error("Invalid loan identifier.");
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.status !== "approved" || loan.endDate >= Date.now()) {
      if (args.skipInactive) return { claimed: false };
      throw new Error("Overdue approved loan not found.");
    }
    if (!new RegExp(`^overdue:${args.loanId}:\\d{4}-\\d{2}-\\d{2}$`).test(args.idempotencyKey)) {
      throw new Error("Invalid reminder key.");
    }
    const existing = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (queryBuilder) =>
        queryBuilder.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (existing) {
      if (existing.type !== "overdue-reminder" || existing.loanId !== loanId) {
        throw new Error("Reminder key belongs to another activity.");
      }
      if (existing.status !== "failed") return { claimed: false };
      await ctx.db.patch(existing._id, {
        status: "queued",
        attemptId: args.attemptId,
        attemptCount: (existing.attemptCount ?? 0) + 1,
        occurredAt: Date.now(),
        detail: "Reminder delivery claimed",
      });
    } else {
      await ctx.db.insert("automationActivity", {
        loanId,
        type: "overdue-reminder",
        status: "queued",
        idempotencyKey: args.idempotencyKey,
        attemptId: args.attemptId,
        attemptCount: 1,
        occurredAt: Date.now(),
        detail: "Reminder delivery claimed",
      });
    }
    const [tool, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId),
    ]);
    return {
      claimed: true,
      loanId: args.loanId,
      idempotencyKey: args.idempotencyKey,
      attemptId: args.attemptId,
      attemptCount: (existing?.attemptCount ?? 0) + 1,
      toolName: tool?.name ?? "Borrowed tool",
      borrowerUserId: borrower?.clerkUserId ?? "unknown",
      borrowerEmail: borrower?.email ?? null,
      dueAt: loan.endDate,
    };
  },
});

export const recordReminder = internalMutation({
  args: {
    loanId: v.string(),
    idempotencyKey: v.string(),
    attemptId: v.string(),
    deliveryStatus: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.string(),
    retryable: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const loanId = ctx.db.normalizeId("loanRequests", args.loanId);
    if (!loanId) throw new Error("Invalid loan identifier.");
    const activity = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (queryBuilder) =>
        queryBuilder.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (!activity || activity.type !== "overdue-reminder" || activity.loanId !== loanId) {
      throw new Error("Reminder claim not found.");
    }
    if (activity.status !== "queued" || activity.attemptId !== args.attemptId) {
      return { updated: false, status: activity.status };
    }
    await ctx.db.patch(activity._id, {
      status: args.deliveryStatus,
      detail: args.detail.slice(0, 200),
      occurredAt: Date.now(),
    });
    if (args.deliveryStatus === "failed" && args.retryable && (activity.attemptCount ?? 1) < 3) {
      const { internal } = await import("./_generated/api");
      await ctx.scheduler.runAfter(
        60_000 * (activity.attemptCount ?? 1),
        internal.nativeAutomation.deliverReminder,
        {
          loanId,
          day: args.idempotencyKey.slice(-10),
        },
      );
    }
    return { updated: true, status: args.deliveryStatus };
  },
});
