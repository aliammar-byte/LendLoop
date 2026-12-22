import { defineApp } from "convex/server";
import { v } from "convex/values";

export default defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    ADMIN_USER_IDS: v.optional(v.string()),
    AUTOMATION_PROVIDER: v.optional(v.union(v.literal("convex"), v.literal("n8n"))),
    EMAIL_DELIVERY_MODE: v.optional(v.union(v.literal("mock"), v.literal("resend"))),
    RESEND_API_KEY: v.optional(v.string()),
    EMAIL_FROM: v.optional(v.string()),
    N8N_REQUEST_WEBHOOK_URL: v.optional(v.string()),
    AUTOMATION_HMAC_SECRET: v.optional(v.string()),
  },
});
