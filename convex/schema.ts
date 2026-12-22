import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const roleValidator = v.union(v.literal("admin"), v.literal("user"));
export const categoryValidator = v.union(
  v.literal("power-tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("hand-tools"),
  v.literal("other"),
);
export const conditionValidator = v.union(
  v.literal("like-new"),
  v.literal("good"),
  v.literal("fair"),
);
export const requestStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("returned"),
);

const schema = defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    clerkUserId: v.string(),
    name: v.string(),
    email: v.optional(v.string()),
    role: roleValidator,
    trustedLender: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_clerk_user_id", ["clerkUserId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    location: v.optional(v.string()),
    pickupPin: v.optional(
      v.object({ latitude: v.number(), longitude: v.number(), label: v.optional(v.string()) }),
    ),
    createdAt: v.number(),
    updatedAt: v.number(),
    deletedAt: v.optional(v.number()),
    approvedReservations: v.optional(
      v.array(
        v.object({ loanId: v.id("loanRequests"), startDate: v.number(), endDate: v.number() }),
      ),
    ),
    availabilityTick: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_category", ["category"])
    .index("by_active", ["deletedAt"])
    .index("by_active_category", ["deletedAt", "category"])
    .index("by_owner_active", ["ownerId", "deletedAt"])
    .index("by_owner_active_category", ["ownerId", "deletedAt", "category"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["deletedAt", "category", "ownerId"],
    }),

  loanRequests: defineTable({
    toolId: v.id("tools"),
    borrowerId: v.id("users"),
    lenderId: v.id("users"),
    startDate: v.number(),
    endDate: v.number(),
    status: requestStatusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
    returnedAt: v.optional(v.number()),
  })
    .index("by_tool", ["toolId"])
    .index("by_tool_status", ["toolId", "status"])
    .index("by_tool_status_borrower", ["toolId", "status", "borrowerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_lender", ["lenderId"])
    .index("by_status_end_date", ["status", "endDate"])
    .index("by_created_at", ["createdAt"]),

  automationActivity: defineTable({
    loanId: v.id("loanRequests"),
    type: v.union(
      v.literal("request-notification"),
      v.literal("status-notification"),
      v.literal("overdue-reminder"),
    ),
    status: v.union(v.literal("queued"), v.literal("sent"), v.literal("failed")),
    idempotencyKey: v.string(),
    attemptId: v.optional(v.string()),
    attemptCount: v.optional(v.number()),
    occurredAt: v.number(),
    detail: v.string(),
  })
    .index("by_loan", ["loanId"])
    .index("by_idempotency_key", ["idempotencyKey"]),
});

export default schema;
