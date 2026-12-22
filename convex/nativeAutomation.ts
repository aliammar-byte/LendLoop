import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { automationProvider } from "./lib/automationProvider";

const eventType = v.union(
  v.literal("request-created"),
  v.literal("request-approved"),
  v.literal("request-declined"),
  v.literal("request-returned"),
);

type Delivery = { status: "sent" | "failed"; detail: string; retryable: boolean };

async function deliverEmail(input: {
  to: string | null | undefined;
  subject: string;
  text: string;
  idempotencyKey: string;
}): Promise<Delivery> {
  const mode = process.env.EMAIL_DELIVERY_MODE ?? "mock";
  if (mode === "mock") {
    return { status: "sent", detail: "Mock notification logged; no email sent", retryable: false };
  }
  if (mode !== "resend") throw new Error("Unknown email delivery mode.");
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from || !input.to) {
    return {
      status: "failed",
      detail: "Email credentials or recipient are missing",
      retryable: false,
    };
  }
  // An uncertain transport result remains claimed for manual reconciliation.
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      "Idempotency-Key": input.idempotencyKey,
    },
    body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text }),
  });
  if (response.ok) {
    return { status: "sent", detail: "Email accepted by provider", retryable: false };
  }
  return {
    status: "failed",
    detail: `Email provider returned HTTP ${response.status}`,
    retryable: response.status === 429 || response.status >= 500,
  };
}

export const claimNotification = internalMutation({
  args: { loanId: v.id("loanRequests"), idempotencyKey: v.string(), attemptId: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const activity = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (query) => query.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (!activity || activity.loanId !== args.loanId || activity.type === "overdue-reminder") {
      throw new Error("Notification activity not found.");
    }
    if (activity.status === "sent" || (activity.status === "queued" && activity.attemptId)) {
      return false;
    }
    await ctx.db.patch(activity._id, {
      status: "queued",
      attemptId: args.attemptId,
      attemptCount: (activity.attemptCount ?? 0) + 1,
      occurredAt: Date.now(),
      detail: "Notification delivery claimed",
    });
    return true;
  },
});

export const finishNotification = internalMutation({
  args: {
    loanId: v.id("loanRequests"),
    idempotencyKey: v.string(),
    attemptId: v.string(),
    eventType,
    status: v.union(v.literal("sent"), v.literal("failed")),
    detail: v.string(),
    retryable: v.boolean(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const activity = await ctx.db
      .query("automationActivity")
      .withIndex("by_idempotency_key", (query) => query.eq("idempotencyKey", args.idempotencyKey))
      .unique();
    if (!activity || activity.loanId !== args.loanId || activity.type === "overdue-reminder") {
      throw new Error("Notification activity not found.");
    }
    if (activity.status !== "queued" || activity.attemptId !== args.attemptId) return false;
    await ctx.db.patch(activity._id, {
      status: args.status,
      detail: args.detail.slice(0, 200),
      occurredAt: Date.now(),
    });
    if (args.status === "failed" && args.retryable && (activity.attemptCount ?? 1) < 3) {
      await ctx.scheduler.runAfter(
        60_000 * (activity.attemptCount ?? 1),
        internal.automation.sendRequestNotification,
        {
          loanId: args.loanId,
          idempotencyKey: args.idempotencyKey,
          eventType: args.eventType,
        },
      );
    }
    return true;
  },
});

export const deliverRequest = internalAction({
  args: { loanId: v.id("loanRequests"), idempotencyKey: v.string(), eventType },
  returns: v.null(),
  handler: async (ctx, args) => {
    const attemptId = crypto.randomUUID();
    if (
      !(await ctx.runMutation(internal.nativeAutomation.claimNotification, {
        loanId: args.loanId,
        idempotencyKey: args.idempotencyKey,
        attemptId,
      }))
    ) {
      return null;
    }
    const payload = await ctx.runQuery(internal.automation.notificationPayload, {
      loanId: args.loanId,
      eventType: args.eventType,
    });
    if (!payload) throw new Error("Notification data is no longer available.");
    const label = {
      "request-created": "New borrowing request",
      "request-approved": "Borrowing request approved",
      "request-declined": "Borrowing request declined",
      "request-returned": "Tool returned",
    }[args.eventType];
    const delivery = await deliverEmail({
      to: payload.recipient.email,
      subject: `LendLoop: ${label}`,
      text: `${label} for ${payload.tool.name}. Open LendLoop to see the request.`,
      idempotencyKey: args.idempotencyKey,
    });
    await ctx.runMutation(internal.nativeAutomation.finishNotification, {
      ...args,
      attemptId,
      ...delivery,
    });
    return null;
  },
});

export const overduePage = internalQuery({
  args: { cursor: v.union(v.string(), v.null()), now: v.number() },
  returns: v.object({
    loanIds: v.array(v.id("loanRequests")),
    cursor: v.string(),
    isDone: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("loanRequests")
      .withIndex("by_status_end_date", (query) =>
        query.eq("status", "approved").lt("endDate", args.now),
      )
      .paginate({ cursor: args.cursor, numItems: 100 });
    return {
      loanIds: page.page.map((loan) => loan._id),
      cursor: page.continueCursor,
      isDone: page.isDone,
    };
  },
});

export const scanOverdue = internalAction({
  args: { cursor: v.optional(v.string()), day: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (automationProvider() === "n8n") return null;
    const day = args.day ?? new Date().toISOString().slice(0, 10);
    const page = await ctx.runQuery(internal.nativeAutomation.overduePage, {
      cursor: args.cursor ?? null,
      now: Date.now(),
    });
    for (const loanId of page.loanIds) {
      await ctx.scheduler.runAfter(0, internal.nativeAutomation.deliverReminder, { loanId, day });
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.nativeAutomation.scanOverdue, {
        cursor: page.cursor,
        day,
      });
    }
    return null;
  },
});

export const deliverReminder = internalAction({
  args: { loanId: v.id("loanRequests"), day: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (automationProvider() === "n8n") return null;
    const idempotencyKey = `overdue:${args.loanId}:${args.day}`;
    const attemptId = crypto.randomUUID();
    const claim = await ctx.runMutation(internal.automation.claimReminder, {
      loanId: args.loanId,
      idempotencyKey,
      attemptId,
      skipInactive: true,
    });
    if (!claim.claimed || claim.dueAt === undefined) return null;
    const delivery = await deliverEmail({
      to: claim.borrowerEmail,
      subject: `LendLoop: ${claim.toolName} is overdue`,
      text: `Your loan of ${claim.toolName} was due on ${new Date(claim.dueAt).toISOString().slice(0, 10)}. Please return it and mark it returned in LendLoop.`,
      idempotencyKey,
    });
    await ctx.runMutation(internal.automation.recordReminder, {
      loanId: args.loanId,
      idempotencyKey,
      attemptId,
      deliveryStatus: delivery.status,
      detail: delivery.detail,
      retryable: delivery.retryable,
    });
    return null;
  },
});
