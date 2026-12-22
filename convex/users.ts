import { v } from "convex/values";
import { paginationOptsValidator, type PaginationOptions } from "convex/server";
import type { QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { isConfiguredAdmin, requireAdmin, requireIdentity, requireUser } from "./lib/auth";
import { cleanText } from "./lib/validation";
import { boundedPage } from "./lib/pagination";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const syncCurrent = mutation({
  args: { name: v.string(), email: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (queryBuilder) =>
        queryBuilder.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    const now = Date.now();
    const name = cleanText(args.name, "Name", 2, 80);
    const email = args.email?.trim().toLowerCase();
    if (email && !EMAIL_PATTERN.test(email)) throw new Error("A valid email address is required.");

    if (existing) {
      await ctx.db.patch(existing._id, {
        name,
        email,
        role: isConfiguredAdmin(identity.subject) ? "admin" : "user",
        updatedAt: now,
      });
      return existing._id;
    }

    return ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      clerkUserId: identity.subject,
      name,
      email,
      role: isConfiguredAdmin(identity.subject) ? "admin" : "user",
      trustedLender: false,
      updatedAt: now,
    });
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const user = await ctx.db
      .query("users")
      .withIndex("by_token", (queryBuilder) =>
        queryBuilder.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
    return user ? { ...user, role: isConfiguredAdmin(identity.subject) ? "admin" : "user" } : null;
  },
});

async function adminUsersPage(ctx: QueryCtx, paginationOpts: PaginationOptions) {
  await requireAdmin(ctx);
  const page = await ctx.db
    .query("users")
    .withIndex("by_clerk_user_id")
    .paginate(boundedPage(paginationOpts));
  return {
    ...page,
    page: page.page.map((user) => ({
      ...user,
      role: isConfiguredAdmin(user.clerkUserId) ? ("admin" as const) : ("user" as const),
    })),
  };
}

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => (await adminUsersPage(ctx, { cursor: null, numItems: 20 })).page,
});

export const listForAdminPage = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, args) => adminUsersPage(ctx, args.paginationOpts),
});

export const setTrustedLender = mutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.userId);
    if (!target) throw new Error("User not found.");
    await ctx.db.patch(args.userId, { trustedLender: args.trusted, updatedAt: Date.now() });
  },
});

export const ensureReady = query({
  args: {},
  handler: async (ctx) => requireUser(ctx),
});
