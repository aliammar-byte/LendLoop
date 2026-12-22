import { v } from "convex/values";
import { internal } from "./_generated/api";
import { mutation, query } from "./_generated/server";
import { categoryValidator, conditionValidator } from "./schema";
import { requireOwnerOrAdmin, requireUser } from "./lib/auth";
import { fail } from "./lib/errors";
import { cleanText } from "./lib/validation";
import { availabilityForLoans } from "./lib/availability";

const toolFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
  location: v.string(),
};

export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const tools = (await ctx.db.query("tools").collect()).filter((tool) => !tool.deletedAt);
    const results = [];
    for (const tool of tools) {
      const loans = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool", (queryBuilder) => queryBuilder.eq("toolId", tool._id))
        .collect();
      if (availabilityForLoans(loans, now) === "available") {
        results.push({ _id: tool._id, name: tool.name, category: tool.category });
      }
    }
    return results;
  },
});

export const listAuthenticated = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    const now = Date.now();
    const tools = (await ctx.db.query("tools").collect()).filter((tool) => !tool.deletedAt);
    return Promise.all(
      tools.map(async (tool) => {
        const [owner, loans] = await Promise.all([
          ctx.db.get(tool.ownerId),
          ctx.db
            .query("loanRequests")
            .withIndex("by_tool", (queryBuilder) => queryBuilder.eq("toolId", tool._id))
            .collect(),
        ]);
        return {
          ...tool,
          availability: availabilityForLoans(loans, now),
          owner: owner
            ? { _id: owner._id, name: owner.name, trustedLender: owner.trustedLender }
            : null,
        };
      }),
    );
  },
});

export const create = mutation({
  args: toolFields,
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    return ctx.db.insert("tools", {
      ownerId: user._id,
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 10, 500),
      location: cleanText(args.location, "Neighborhood", 2, 80),
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const update = mutation({
  args: { toolId: v.id("tools"), ...toolFields },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
    if (tool.ownerId !== user._id) fail("FORBIDDEN", "You can only edit your own listings.");
    await ctx.db.patch(args.toolId, {
      name: cleanText(args.name, "Name", 2, 80),
      category: args.category,
      condition: args.condition,
      description: cleanText(args.description, "Description", 10, 500),
      location: cleanText(args.location, "Neighborhood", 2, 80),
      updatedAt: Date.now(),
    });
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
    requireOwnerOrAdmin(user, tool.ownerId);
    const loans = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool", (queryBuilder) => queryBuilder.eq("toolId", tool._id))
      .collect();
    if (loans.some((loan) => loan.status === "approved")) {
      fail("CONFLICT", "Return the active loan before removing this listing.");
    }
    const now = Date.now();
    for (const loan of loans) {
      if (loan.status === "pending") {
        await ctx.db.patch(loan._id, { status: "declined", updatedAt: now });
        const idempotencyKey = `${loan._id}:status-declined:${now}`;
        await ctx.db.insert("automationActivity", {
          loanId: loan._id,
          type: "status-notification",
          status: "queued",
          idempotencyKey,
          occurredAt: now,
          detail: "Listing removal decline notification queued",
        });
        await ctx.scheduler.runAfter(0, internal.automation.sendRequestNotification, {
          loanId: loan._id,
          idempotencyKey,
          eventType: "request-declined",
        });
      }
    }
    await ctx.db.patch(tool._id, { deletedAt: now, updatedAt: now });
  },
});
