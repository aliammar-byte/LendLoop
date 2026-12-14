# ADR 0001: Signed, Minimal Automation Boundary

- Status: Accepted
- Date: 2026-12-15
- Author: Ali Ammar

## Context

Convex owns authorization and lending state, while n8n handles notifications and scheduled reminders. A workflow export is editable and its webhook is reachable over the network, so neither side should trust requests based on network location alone. Retries must also be safe.

## Decision

Every cross-system request uses HMAC-SHA-256 over a canonical string:

```text
<unix-ms>.<HTTP-METHOD>.<URL-PATH>.<exact-body>
```

The receiver rejects timestamps outside a 5-minute window and compares signatures in constant time. Secrets live in Convex environment variables and n8n environment-backed credentials, never in workflow JSON. Request events and reminder write-backs carry deterministic idempotency keys. Convex is the source of truth and exposes only the recipient, tool, date, and state fields needed by each workflow.

## Consequences

- A leaked payload cannot be modified without invalidating its signature.
- Captured requests have a short replay window; idempotency prevents duplicate effects during that window.
- Key rotation requires briefly coordinating both systems.
- Production should move replay keys from workflow static data to durable Redis or a database with TTLs.
