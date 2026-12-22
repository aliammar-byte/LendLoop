import type { GenericDatabaseReader, UserIdentity } from "convex/server";
import type { DataModel, Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { fail } from "./errors";

type AuthContext = Pick<QueryCtx | MutationCtx, "auth" | "db">;

export async function requireIdentity(ctx: Pick<AuthContext, "auth">): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) fail("UNAUTHENTICATED", "Sign in to continue.");
  return identity;
}

export async function findUserByIdentity(
  db: GenericDatabaseReader<DataModel>,
  identity: UserIdentity,
): Promise<Doc<"users"> | null> {
  return db
    .query("users")
    .withIndex("by_token", (query) => query.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireUser(ctx: AuthContext): Promise<Doc<"users">> {
  const identity = await requireIdentity(ctx);
  const user = await findUserByIdentity(ctx.db, identity);
  if (!user) fail("FORBIDDEN", "Finish account setup before using LendLoop.");
  return { ...user, role: isConfiguredAdmin(identity.subject) ? "admin" : "user" };
}

export function isConfiguredAdmin(subject: string): boolean {
  return (process.env.ADMIN_USER_IDS ?? "").split(",").some((value) => value.trim() === subject);
}

export async function requireAdmin(ctx: AuthContext): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") fail("FORBIDDEN", "Administrator access is required.");
  return user;
}

export function requireOwnerOrAdmin(user: Doc<"users">, ownerId: Doc<"tools">["ownerId"]): void {
  if (user.role !== "admin" && user._id !== ownerId) {
    fail("FORBIDDEN", "You can only manage your own listings.");
  }
}
