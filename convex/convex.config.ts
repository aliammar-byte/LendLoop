import { defineApp } from "convex/server";
import { v } from "convex/values";

export default defineApp({
  env: {
    CLERK_JWT_ISSUER_DOMAIN: v.string(),
    ADMIN_USER_IDS: v.optional(v.string()),
    N8N_REQUEST_WEBHOOK_URL: v.string(),
    AUTOMATION_HMAC_SECRET: v.string(),
  },
});
