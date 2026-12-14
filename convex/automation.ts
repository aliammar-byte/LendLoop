import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { signPayload, signatureMessage } from "./lib/signatures";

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

export const recordReminder = internalMutation({
  args: { loanId: v.string(), idempotencyKey: v.string(), detail: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (queryBuilder) =>
        queryBuilder.eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();
    if (existing) return { created: false };
    const loanId = ctx.db.normalizeId("loanRequests", args.loanId);
    if (!loanId) throw new Error("Invalid loan identifier.");
    const loan = await ctx.db.get(loanId);
    if (!loan || loan.status !== "approved") throw new Error("Active loan not found.");
    await ctx.db.insert("automationActivity", {
      loanId: loan._id,
      type: "overdue-reminder",
      status: "sent",
      idempotencyKey: args.idempotencyKey,
      occurredAt: Date.now(),
      detail: args.detail.slice(0, 200),
    });
    return { created: true };
  },
});
