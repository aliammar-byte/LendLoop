export function automationProvider(): "convex" | "n8n" {
  const configured = process.env.AUTOMATION_PROVIDER;
  if (configured === "convex" || configured === "n8n") return configured;
  if (configured) throw new Error("Unknown automation provider.");
  return process.env.N8N_REQUEST_WEBHOOK_URL ? "n8n" : "convex";
}
