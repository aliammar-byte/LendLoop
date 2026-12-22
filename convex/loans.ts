import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireUser } from "./lib/auth";
import { fail } from "./lib/errors";
import { rangesOverlap, validateDateRange } from "./lib/validation";
import { isOverdueUnreturned } from "./lib/availability";
import { boundedPage } from "./lib/pagination";

export const request = mutation({
  args: { toolId: v.id("tools"), startDate: v.number(), endDate: v.number() },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    validateDateRange(args.startDate, args.endDate);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
    if (tool.ownerId === borrower._id) fail("INVALID_INPUT", "You cannot borrow your own tool.");
    const approved = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool_status", (query) => query.eq("toolId", tool._id).eq("status", "approved"))
      .collect();
    const ownPending = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool_status_borrower", (query) =>
        query.eq("toolId", tool._id).eq("status", "pending").eq("borrowerId", borrower._id),
      )
      .collect();
    if (approved.some((loan) => isOverdueUnreturned(loan, Date.now()))) {
      fail(
        "CONFLICT",
        "This tool has an overdue loan and cannot be borrowed until it is returned.",
      );
    }
    if (
      [...approved, ...ownPending].some(
        (loan) =>
          (loan.status === "approved" ||
            (loan.status === "pending" && loan.borrowerId === borrower._id)) &&
          rangesOverlap(loan.startDate, loan.endDate, args.startDate, args.endDate),
      )
    ) {
      fail("CONFLICT", "Those dates overlap an approved loan or your existing request.");
    }
    const now = Date.now();
    const loanId = await ctx.db.insert("loanRequests", {
      toolId: tool._id,
      borrowerId: borrower._id,
      lenderId: tool.ownerId,
      startDate: args.startDate,
      endDate: args.endDate,
      status: "pending",
      createdAt: now,
      updatedAt: now,
    });
    const idempotencyKey = `${loanId}:request-created:${now}`;
    await ctx.db.insert("automationActivity", {
      loanId,
      type: "request-notification",
      status: "queued",
      idempotencyKey,
      occurredAt: now,
      detail: "Borrow request notification queued",
    });
    await ctx.scheduler.runAfter(0, internal.automation.sendRequestNotification, {
      loanId,
      idempotencyKey,
      eventType: "request-created",
    });
    return loanId;
  },
});

export const respond = mutation({
  args: {
    loanId: v.id("loanRequests"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) fail("NOT_FOUND", "Request not found.");
    if (user.role !== "admin" && loan.lenderId !== user._id) {
      fail("FORBIDDEN", "Only the lender can approve or decline this request.");
    }
    if (loan.status !== "pending") fail("CONFLICT", "This request has already been handled.");
    if (args.decision === "approved") {
      const loans = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool_status", (query) =>
          query.eq("toolId", loan.toolId).eq("status", "approved"),
        )
        .collect();
      if (loans.some((other) => other._id !== loan._id && isOverdueUnreturned(other, Date.now()))) {
        fail("CONFLICT", "Return the overdue loan before approving another request.");
      }
      if (
        loans.some(
          (other) =>
            other._id !== loan._id &&
            other.status === "approved" &&
            rangesOverlap(other.startDate, other.endDate, loan.startDate, loan.endDate),
        )
      ) {
        fail("CONFLICT", "This tool is already reserved for part of that date range.");
      }
    }
    const now = Date.now();
    await ctx.db.patch(loan._id, { status: args.decision, updatedAt: now });
    if (args.decision === "approved") {
      const tool = await ctx.db.get(loan.toolId);
      if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
      const existing =
        tool.approvedReservations ??
        (
          await ctx.db
            .query("loanRequests")
            .withIndex("by_tool_status", (query) =>
              query.eq("toolId", tool._id).eq("status", "approved"),
            )
            .collect()
        )
          .filter((other) => other._id !== loan._id)
          .map((other) => ({
            loanId: other._id,
            startDate: other.startDate,
            endDate: other.endDate,
          }));
      await ctx.db.patch(tool._id, {
        approvedReservations: [
          ...existing,
          { loanId: loan._id, startDate: loan.startDate, endDate: loan.endDate },
        ],
      });
      if (loan.startDate > now) {
        await ctx.scheduler.runAt(loan.startDate, internal.tools.touchAvailability, {
          loanId: loan._id,
        });
      }
      if (loan.endDate >= now) {
        await ctx.scheduler.runAt(loan.endDate + 1, internal.tools.touchAvailability, {
          loanId: loan._id,
        });
      }
    }
    const idempotencyKey = `${loan._id}:status-${args.decision}:${now}`;
    await ctx.db.insert("automationActivity", {
      loanId: loan._id,
      type: "status-notification",
      status: "queued",
      idempotencyKey,
      occurredAt: now,
      detail: `Request ${args.decision} notification queued`,
    });
    await ctx.scheduler.runAfter(0, internal.automation.sendRequestNotification, {
      loanId: loan._id,
      idempotencyKey,
      eventType: `request-${args.decision}`,
    });
  },
});

export const markReturned = mutation({
  args: { loanId: v.id("loanRequests") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) fail("NOT_FOUND", "Loan not found.");
    if (user.role !== "admin" && loan.lenderId !== user._id && loan.borrowerId !== user._id) {
      fail("FORBIDDEN", "Only people involved in this loan can mark it returned.");
    }
    if (loan.status !== "approved") fail("CONFLICT", "Only approved loans can be returned.");
    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "returned", returnedAt: now, updatedAt: now });
    const tool = await ctx.db.get(loan.toolId);
    if (tool?.approvedReservations) {
      await ctx.db.patch(tool._id, {
        approvedReservations: tool.approvedReservations.filter(
          (reservation) => reservation.loanId !== loan._id,
        ),
      });
    }
    const idempotencyKey = `${loan._id}:status-returned:${now}`;
    await ctx.db.insert("automationActivity", {
      loanId: loan._id,
      type: "status-notification",
      status: "queued",
      idempotencyKey,
      occurredAt: now,
      detail: "Return notification queued",
    });
    await ctx.scheduler.runAfter(0, internal.automation.sendRequestNotification, {
      loanId: loan._id,
      idempotencyKey,
      eventType: "request-returned",
    });
  },
});

export const dashboard = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const adminLoans =
      user.role === "admin"
        ? await ctx.db.query("loanRequests").withIndex("by_created_at").order("desc").take(20)
        : [];
    const loans = [
      ...(await ctx.db
        .query("loanRequests")
        .withIndex("by_borrower", (queryBuilder) => queryBuilder.eq("borrowerId", user._id))
        .collect()),
      ...(await ctx.db
        .query("loanRequests")
        .withIndex("by_lender", (queryBuilder) => queryBuilder.eq("lenderId", user._id))
        .collect()),
    ];
    const uniqueLoans = [
      ...new Map([...loans, ...adminLoans].map((loan) => [loan._id, loan])).values(),
    ];
    const enriched = await Promise.all(
      uniqueLoans.map(async (loan) => {
        const [tool, borrower, lender, activity] = await Promise.all([
          ctx.db.get(loan.toolId),
          ctx.db.get(loan.borrowerId),
          ctx.db.get(loan.lenderId),
          ctx.db
            .query("automationActivity")
            .withIndex("by_loan", (queryBuilder) => queryBuilder.eq("loanId", loan._id))
            .order("desc")
            .take(5),
        ]);
        return {
          ...loan,
          isOverdue: isOverdueUnreturned(loan, Date.now()),
          toolName: tool?.name ?? "Removed listing",
          borrowerName: borrower?.name ?? "Unknown borrower",
          lenderName: lender?.name ?? "Unknown lender",
          activity,
        };
      }),
    );
    return {
      myRequests: enriched.filter((loan) => loan.borrowerId === user._id),
      incoming: enriched.filter((loan) => loan.lenderId === user._id),
      allLoans:
        user.role === "admin"
          ? enriched.filter((loan) => adminLoans.some((item) => item._id === loan._id))
          : [],
    };
  },
});

export const adminHistory = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const page = await ctx.db
      .query("loanRequests")
      .withIndex("by_created_at")
      .order("desc")
      .paginate(boundedPage(args.paginationOpts));
    const tools = new Map(
      await Promise.all(
        [...new Set(page.page.map((loan) => loan.toolId))].map(
          async (id) => [id, await ctx.db.get(id)] as const,
        ),
      ),
    );
    const users = new Map(
      await Promise.all(
        [...new Set(page.page.flatMap((loan) => [loan.borrowerId, loan.lenderId]))].map(
          async (id) => [id, await ctx.db.get(id)] as const,
        ),
      ),
    );
    return {
      ...page,
      page: page.page.map((loan) => ({
        ...loan,
        isOverdue: isOverdueUnreturned(loan, Date.now()),
        toolName: tools.get(loan.toolId)?.name ?? "Removed listing",
        borrowerName: users.get(loan.borrowerId)?.name ?? "Unknown borrower",
        lenderName: users.get(loan.lenderId)?.name ?? "Unknown lender",
        activity: [],
      })),
    };
  },
});
