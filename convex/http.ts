import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { isFreshTimestamp, signatureMessage, verifySignature } from "./lib/signatures";

const http = httpRouter();

function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

async function authenticate(request: Request, body: string): Promise<boolean> {
  const secret = process.env.AUTOMATION_HMAC_SECRET;
  const timestamp = request.headers.get("x-lendloop-timestamp") ?? "";
  const signature = request.headers.get("x-lendloop-signature") ?? "";
  if (!secret || secret.length < 32 || !isFreshTimestamp(timestamp)) return false;
  const pathname = new URL(request.url).pathname;
  return verifySignature(
    secret,
    signatureMessage(timestamp, request.method, pathname, body),
    signature,
  );
}

http.route({
  path: "/automation/overdue",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    if (!(await authenticate(request, ""))) return json({ error: "Unauthorized" }, 401);
    const loans = await ctx.runQuery(internal.automation.overdueLoans, { now: Date.now() });
    return json({ loans });
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const body = await request.text();
    if (!(await authenticate(request, body))) return json({ error: "Unauthorized" }, 401);
    let input: unknown;
    try {
      input = JSON.parse(body);
    } catch {
      return json({ error: "Invalid JSON" }, 400);
    }
    if (!isReminderInput(input)) return json({ error: "Invalid reminder payload" }, 400);
    const result = await ctx.runMutation(internal.automation.recordReminder, input);
    return json(result, result.created ? 201 : 200);
  }),
});

function isReminderInput(
  input: unknown,
): input is { loanId: string; idempotencyKey: string; detail: string } {
  if (!input || typeof input !== "object") return false;
  const value = input as Record<string, unknown>;
  return (
    typeof value.loanId === "string" &&
    typeof value.idempotencyKey === "string" &&
    value.idempotencyKey.length <= 200 &&
    typeof value.detail === "string" &&
    value.detail.length <= 200
  );
}

export default http;
