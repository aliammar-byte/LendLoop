export function GET() {
  return Response.json(
    { status: "ok", service: "lendloop-web", timestamp: new Date().toISOString() },
    { headers: { "cache-control": "no-store" } },
  );
}
