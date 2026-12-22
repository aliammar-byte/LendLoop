import { v } from "convex/values";
import { paginationOptsValidator, type PaginationOptions } from "convex/server";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { categoryValidator, conditionValidator } from "./schema";
import { requireOwnerOrAdmin, requireUser } from "./lib/auth";
import { fail } from "./lib/errors";
import { cleanText } from "./lib/validation";
import { legacyReservations, toolAvailability } from "./lib/toolCatalog";
import { boundedPage } from "./lib/pagination";

const toolFields = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
  location: v.string(),
  pickupPin: v.optional(
    v.union(
      v.null(),
      v.object({ latitude: v.number(), longitude: v.number(), label: v.optional(v.string()) }),
    ),
  ),
};

function validatedPin(
  pin: { latitude: number; longitude: number; label?: string } | null | undefined,
) {
  if (pin == null) return undefined;
  if (!Number.isFinite(pin.latitude) || pin.latitude < -90 || pin.latitude > 90)
    fail("INVALID_INPUT", "Latitude must be between -90 and 90.");
  if (!Number.isFinite(pin.longitude) || pin.longitude < -180 || pin.longitude > 180)
    fail("INVALID_INPUT", "Longitude must be between -180 and 180.");
  return {
    latitude: pin.latitude,
    longitude: pin.longitude,
    label: pin.label ? cleanText(pin.label, "Pickup label", 2, 100) : undefined,
  };
}

async function publicCatalogPage(ctx: QueryCtx, paginationOpts: PaginationOptions) {
  const now = Date.now();
  const page = await ctx.db
    .query("tools")
    .withIndex("by_active", (query) => query.eq("deletedAt", undefined))
    .order("desc")
    .paginate(boundedPage(paginationOpts));
  const legacy = await legacyReservations(ctx.db, page.page);
  return {
    ...page,
    page: page.page
      .filter((tool) => toolAvailability(tool, legacy, now) === "available")
      .map((tool) => ({ _id: tool._id, name: tool.name, category: tool.category })),
  };
}

export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => (await publicCatalogPage(ctx, { cursor: null, numItems: 20 })).page,
});

export const listPublicPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => publicCatalogPage(ctx, args.paginationOpts),
});

type CatalogArgs = {
  paginationOpts: PaginationOptions;
  scope: "all" | "mine";
  category?: Doc<"tools">["category"];
  search?: string;
};

async function authenticatedCatalogPage(ctx: QueryCtx, args: CatalogArgs) {
  const user = await requireUser(ctx);
  const now = Date.now();
  const search = args.search?.trim();
  if (search && search.length > 80) fail("INVALID_INPUT", "Search is too long.");
  const page = search
    ? await ctx.db
        .query("tools")
        .withSearchIndex("search_name", (query) => {
          let filtered = query.search("name", search).eq("deletedAt", undefined);
          if (args.category) filtered = filtered.eq("category", args.category);
          if (args.scope === "mine") filtered = filtered.eq("ownerId", user._id);
          return filtered;
        })
        .paginate(boundedPage(args.paginationOpts))
    : args.scope === "mine"
      ? args.category
        ? await ctx.db
            .query("tools")
            .withIndex("by_owner_active_category", (query) =>
              query
                .eq("ownerId", user._id)
                .eq("deletedAt", undefined)
                .eq("category", args.category!),
            )
            .order("desc")
            .paginate(boundedPage(args.paginationOpts))
        : await ctx.db
            .query("tools")
            .withIndex("by_owner_active", (query) =>
              query.eq("ownerId", user._id).eq("deletedAt", undefined),
            )
            .order("desc")
            .paginate(boundedPage(args.paginationOpts))
      : args.category
        ? await ctx.db
            .query("tools")
            .withIndex("by_active_category", (query) =>
              query.eq("deletedAt", undefined).eq("category", args.category!),
            )
            .order("desc")
            .paginate(boundedPage(args.paginationOpts))
        : await ctx.db
            .query("tools")
            .withIndex("by_active", (query) => query.eq("deletedAt", undefined))
            .order("desc")
            .paginate(boundedPage(args.paginationOpts));
  const legacy = await legacyReservations(ctx.db, page.page);
  const owners = new Map(
    await Promise.all(
      [...new Set(page.page.map((tool) => tool.ownerId))].map(
        async (id) => [id, await ctx.db.get(id)] as const,
      ),
    ),
  );
  return {
    ...page,
    page: page.page.map((tool) => {
      const owner = owners.get(tool.ownerId);
      return {
        _id: tool._id,
        _creationTime: tool._creationTime,
        ownerId: tool.ownerId,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        location: tool.location,
        hasPickupPin: Boolean(tool.pickupPin),
        availability: toolAvailability(tool, legacy, now),
        owner: owner
          ? { _id: owner._id, name: owner.name, trustedLender: owner.trustedLender }
          : null,
      };
    }),
  };
}

export const listAuthenticated = query({
  args: {},
  handler: async (ctx) =>
    (
      await authenticatedCatalogPage(ctx, {
        paginationOpts: { cursor: null, numItems: 20 },
        scope: "all",
      })
    ).page,
});

export const listAuthenticatedPage = query({
  args: {
    paginationOpts: paginationOptsValidator,
    scope: v.union(v.literal("all"), v.literal("mine")),
    category: v.optional(categoryValidator),
    search: v.optional(v.string()),
  },
  handler: async (ctx, args) => authenticatedCatalogPage(ctx, args),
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
      pickupPin: validatedPin(args.pickupPin),
      approvedReservations: [],
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const backfillApprovedReservations = internalMutation({
  args: { cursor: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("tools")
      .paginate({ cursor: args.cursor ?? null, numItems: 20 });
    for (const tool of page.page) {
      if (tool.approvedReservations) continue;
      const loans = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool_status", (query) =>
          query.eq("toolId", tool._id).eq("status", "approved"),
        )
        .collect();
      await ctx.db.patch(tool._id, {
        approvedReservations: loans.map((loan) => ({
          loanId: loan._id,
          startDate: loan.startDate,
          endDate: loan.endDate,
        })),
      });
      const now = Date.now();
      for (const loan of loans) {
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
    }
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.tools.backfillApprovedReservations, {
        cursor: page.continueCursor,
      });
  },
});

export const touchAvailability = internalMutation({
  args: { loanId: v.id("loanRequests") },
  handler: async (ctx, args) => {
    const loan = await ctx.db.get(args.loanId);
    if (!loan || loan.status !== "approved") return;
    const tool = await ctx.db.get(loan.toolId);
    if (tool && !tool.deletedAt) await ctx.db.patch(tool._id, { availabilityTick: Date.now() });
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
      ...(args.pickupPin !== undefined ? { pickupPin: validatedPin(args.pickupPin) } : {}),
      updatedAt: Date.now(),
    });
  },
});

export const privateLocation = query({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
    if (tool.ownerId !== user._id) {
      const approved = await ctx.db
        .query("loanRequests")
        .withIndex("by_tool_status_borrower", (query) =>
          query.eq("toolId", tool._id).eq("status", "approved").eq("borrowerId", user._id),
        )
        .first();
      if (!approved) fail("FORBIDDEN", "Pickup location is available after approval.");
    }
    return tool.pickupPin ?? null;
  },
});

export const remove = mutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.deletedAt) fail("NOT_FOUND", "Listing not found.");
    requireOwnerOrAdmin(user, tool.ownerId);
    const approved = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool_status", (queryBuilder) =>
        queryBuilder.eq("toolId", tool._id).eq("status", "approved"),
      )
      .first();
    if (approved) {
      fail("CONFLICT", "Return the active loan before removing this listing.");
    }
    const pending = await ctx.db
      .query("loanRequests")
      .withIndex("by_tool_status", (query) => query.eq("toolId", tool._id).eq("status", "pending"))
      .collect();
    const now = Date.now();
    for (const loan of pending) {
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
    await ctx.db.patch(tool._id, { deletedAt: now, updatedAt: now });
  },
});
