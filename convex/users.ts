import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireAdmin, requireIdentity, requireUser } from "./lib/auth";
import { cleanText } from "./lib/validation";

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

    const adminIds = new Set(
      (process.env.ADMIN_USER_IDS ?? "")
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean),
    );

    if (existing) {
      await ctx.db.patch(existing._id, {
        name,
        email,
        role: adminIds.has(identity.subject) ? "admin" : "user",
        updatedAt: now,
      });
      return existing._id;
    }

    return ctx.db.insert("users", {
      tokenIdentifier: identity.tokenIdentifier,
      clerkUserId: identity.subject,
      name,
      email,
      role: adminIds.has(identity.subject) ? "admin" : "user",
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
    return ctx.db
      .query("users")
      .withIndex("by_token", (queryBuilder) =>
        queryBuilder.eq("tokenIdentifier", identity.tokenIdentifier),
      )
      .unique();
  },
});

export const listForAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    return ctx.db.query("users").collect();
  },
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
