# LendLoop

LendLoop is a neighborhood tool-lending board for people who want to borrow what they need and put idle equipment to work.

## Problem & Solution

Useful tools often sit unused while nearby neighbors buy the same equipment for a single job. LendLoop provides a privacy-conscious public catalog, a signed-in lending workflow, role-based moderation, and reliable n8n automation for request updates and overdue reminders. Convex remains the source of truth; n8n receives only the fields required to deliver each notification.

## Features

- Public, real-time list of available tool names and categories with no owner details.
- Clerk authentication with an opt-in protected dashboard.
- Create, edit, and remove owned listings with category, condition, and description.
- Date-range borrowing, collision-safe approvals, declines, and returns.
- URL-backed category filters and dashboard views for listings, requests, and incoming requests.
- Convex-enforced user/admin authorization on every protected function.
- Admin listing removal, complete loan visibility, and Trusted Lender management.
- Signed request notifications and scheduled overdue reminders in exported n8n workflows.
- Idempotent automation write-backs, 3-attempt retries, visible failure workflow, and recent loan activity.
- Accessible keyboard navigation, clear focus states, responsive layouts, reduced-motion support, and semantic forms.

## Tech Stack

| Technology     | Version | Why                                                                                                             |
| -------------- | ------: | --------------------------------------------------------------------------------------------------------------- |
| Next.js        |  16.5.1 | Current stable App Router framework with strong React/TypeScript demand and first-class deployment support.     |
| React          |  19.3.1 | Current stable UI runtime with transitions and server-component support.                                        |
| TypeScript     |   6.0.3 | Newest release supported by the pinned Next.js toolchain; strict checks protect backend contracts.              |
| Clerk          |  7.15.0 | Maintained authentication platform with a supported Convex JWT integration.                                     |
| Convex         |  1.51.2 | Reactive database and transactional TypeScript functions make authorization and date collision checks cohesive. |
| n8n            | 2.50.11 | Popular self-hostable workflow engine with schedules, webhooks, retries, and portable JSON exports.             |
| Vitest         |   5.1.2 | Fast TypeScript-native unit testing with V8 coverage.                                                           |
| Docker Compose |      v2 | Reproducible n8n runtime with encrypted persisted credentials.                                                  |

PostgreSQL plus a Node API would offer more infrastructure control, but it adds migrations, websocket plumbing, and deployment surface that do not improve this assignment. Temporal would provide stronger long-running workflow guarantees than n8n, but it does not satisfy the required automation stack and is excessive for two short workflows.

## Architecture

```mermaid
flowchart LR
  Browser[Next.js App Router] -->|Clerk session| Clerk[Clerk]
  Browser -->|JWT queries and mutations| Convex[Convex functions and data]
  Clerk -->|JWT issuer and claims| Convex
  Convex -->|HMAC signed event| RequestFlow[n8n request workflow]
  Schedule[n8n daily schedule] -->|HMAC signed GET| Convex
  Schedule -->|mock reminder| Borrower[Borrower notification]
  Schedule -->|HMAC signed idempotent POST| Convex
  RequestFlow -->|logged mock notification| Recipient[Lender or borrower]
  RequestFlow -. terminal error .-> ErrorFlow[n8n error workflow]
  Schedule -. terminal error .-> ErrorFlow
```

Convex mutations enforce all ownership and role checks. A request approval and its overlap check run in one serializable mutation. Listing removal is a soft delete so loan and audit history remain intact. The signed automation boundary is documented in [ADR 0001](docs/adr/0001-signed-automation-boundary.md).

## Prerequisites

- Node.js 22.16.0
- npm 10.9.2
- Docker Desktop 4.x with Docker Compose v2 (for local n8n)
- A Clerk application with the Convex integration enabled
- A Convex account and development deployment
- A public HTTPS tunnel when a hosted Convex action must call local n8n (Cloudflare Tunnel or ngrok)

## Getting Started

```powershell
git clone <repository-url> LendLoop
Set-Location LendLoop
npm ci
Copy-Item .env.example .env.local
```

Create Clerk and Convex projects, then replace the client values in `.env.local`. In Clerk, enable the Convex integration and copy its issuer domain. Configure Convex and start its development watcher:

```powershell
npx convex dev
npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://your-instance.clerk.accounts.dev"
npx convex env set ADMIN_USER_IDS "user_your_clerk_user_id"
npx convex env set AUTOMATION_HMAC_SECRET "your-32-byte-or-longer-random-secret"
npx convex env set N8N_REQUEST_WEBHOOK_URL "https://your-public-n8n-host/webhook/lendloop-request"
```

Start the app in a second terminal:

```powershell
npm run dev
```

Open `http://localhost:3000`. The public page works without authentication. Sign in once to create the corresponding Convex user record; a Clerk subject listed in `ADMIN_USER_IDS` receives the admin role.

### Run n8n Locally

Keep the automation secret identical in Convex and `.env.local`, but use a different random value for `N8N_ENCRYPTION_KEY`.

```powershell
docker compose up -d n8n
docker compose ps
```

Open `http://localhost:5678`, create the local owner account, and import these files through **Workflows → Import from File** in this order:

1. `n8n/workflows/error-handler.json`
2. `n8n/workflows/request-notification.json`
3. `n8n/workflows/overdue-reminders.json`

Activate the error handler first, then the two primary workflows. Local n8n must be reachable at the public HTTPS URL configured in `N8N_REQUEST_WEBHOOK_URL`; the daily workflow can call the hosted `CONVEX_SITE_URL` directly. The Compose service binds n8n to loopback only, persists encrypted state in a named volume, and enables only the `crypto` built-in required by the signature nodes.

## Configuration

Copy `.env.example` to `.env.local`. Never commit the populated file.

| Variable                            | Runtime      | Purpose                                          | Example                                            | Required |
| ----------------------------------- | ------------ | ------------------------------------------------ | -------------------------------------------------- | -------- |
| `NEXT_PUBLIC_CONVEX_URL`            | Next.js      | Convex client deployment URL                     | `https://calm-otter-123.convex.cloud`              | Yes      |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Next.js      | Public Clerk browser key                         | `pk_test_...`                                      | Yes      |
| `CLERK_SECRET_KEY`                  | Next.js      | Clerk server credential                          | `sk_test_...`                                      | Yes      |
| `CLERK_JWT_ISSUER_DOMAIN`           | Convex       | Trusted Clerk JWT issuer                         | `https://calm-otter.clerk.accounts.dev`            | Yes      |
| `ADMIN_USER_IDS`                    | Convex       | Comma-separated Clerk subjects promoted to admin | `user_2abc...`                                     | No       |
| `N8N_REQUEST_WEBHOOK_URL`           | Convex       | Production webhook for request events            | `https://n8n.example.com/webhook/lendloop-request` | Yes      |
| `AUTOMATION_HMAC_SECRET`            | Convex + n8n | Shared HMAC key, minimum 32 random bytes         | generated secret                                   | Yes      |
| `N8N_ENCRYPTION_KEY`                | n8n          | Encrypts stored n8n credentials                  | distinct generated key                             | Yes      |
| `N8N_HOST`                          | n8n          | n8n host name                                    | `localhost`                                        | Yes      |
| `N8N_PROTOCOL`                      | n8n          | External protocol                                | `http`                                             | Yes      |
| `WEBHOOK_URL`                       | n8n          | Base URL used to register webhooks               | `https://n8n.example.com/`                         | Yes      |
| `CONVEX_SITE_URL`                   | n8n          | Convex HTTP Actions origin                       | `https://calm-otter-123.convex.site`               | Yes      |
| `GENERIC_TIMEZONE`                  | n8n          | Daily schedule timezone                          | `Asia/Karachi`                                     | Yes      |

Generate secrets locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set Convex variables with `npx convex env set`; Convex does not read the Next.js `.env.local` file.

## Usage

1. Visit `/` to see available tool names and categories.
2. Select **Sign In to Lend or Borrow** and authenticate through Clerk.
3. Open **My Listings → List a Tool** to publish equipment.
4. Open **All Tools**, choose **Request to Borrow**, and submit an inclusive date range of up to 30 days.
5. The owner handles it under **Incoming**. Approval is rejected if another approved loan overlaps.
6. Either participant can mark an approved loan returned.
7. Admins can remove any inactive listing and manage Trusted Lender status below the dashboard.

Routes:

| Route                   | Access    | Purpose                                     |
| ----------------------- | --------- | ------------------------------------------- |
| `/`                     | Public    | Privacy-minimized catalog and Clerk sign-in |
| `/dashboard`            | Signed in | Tool, request, incoming, and admin views    |
| `/api/health`           | Public    | Stateless web health check                  |
| `/automation/overdue`   | HMAC only | Minimal overdue-loan feed for n8n           |
| `/automation/reminders` | HMAC only | Idempotent reminder activity write-back     |

## Security & Data Minimization

- Convex functions derive identity from verified Clerk JWTs; client-supplied owner IDs and roles are never trusted.
- Admin membership comes from Clerk subject IDs in a server-only Convex environment variable, not editable profile metadata or email.
- Public queries return only `_id`, name, and category. Notification payloads contain only recipient routing, tool name, dates, and status.
- Cross-system messages use HMAC-SHA-256 over timestamp, method, path, and exact body. Receivers reject requests older than 5 minutes.
- Reminder and notification effects have deterministic idempotency keys. Duplicate write-backs return success without inserting activity.
- Workflow exports contain no credentials. n8n reads secrets from its environment and encrypts persisted settings with a distinct key.
- User text is normalized and length-limited at the Convex boundary. Enumerations and IDs use Convex validators.
- Security headers disable framing, MIME sniffing, sensitive browser permissions, and permissive referrer behavior.
- Removed listings are retained as soft-deleted records to preserve loan history and audit context.

## Testing & Quality Checks

```powershell
npm run format:check
npm run lint
npm run typecheck
npm test
npm run validate:workflows
npm run build
```

`npm run check` runs the same sequence when `.env.local` contains valid public Clerk and Convex values. Tests cover date overlap/range rules, input normalization, HMAC verification and freshness, and presentation helpers. CI runs formatting, ESLint, strict TypeScript, coverage, workflow and Docker Compose validation, and a production build.

## Deployment

Build and run the non-root, multi-stage web image:

```powershell
docker build -t lendloop-web:1.0.0 .
docker run --rm -p 3000:3000 --env-file .env.local lendloop-web:1.0.0
```

Deploy Convex with `npx convex deploy`, configure the production Clerk issuer and automation variables on that deployment, and use its `.convex.site` URL in n8n. Deploy the Next.js app to Vercel or any Node 22 container platform. Host n8n behind TLS with persistent storage, configure `WEBHOOK_URL` to its public origin, import the exports, and activate the error workflow before the primary flows.

### Production Changes

- Run n8n in queue mode with PostgreSQL and Redis, multiple workers, encrypted backups, and a monitored dead-letter process.
- Store replay/idempotency keys in durable Redis with TTLs instead of n8n workflow static data.
- Deliver through a transactional email provider with verified domains, unsubscribe handling where applicable, and redacted structured logs.
- Put n8n behind a reverse proxy/WAF, restrict the editor with SSO and MFA, rotate HMAC keys with overlap, and add per-user mutation rate limits.
- Add Clerk organization or neighborhood membership, invitation verification, moderation reporting, and explicit retention/deletion policies.
- Add OpenTelemetry traces, Convex/n8n alerting, uptime checks, Sentry, and dashboards for latency, workflow failures, and reminder delivery.
- Add Playwright browser tests against isolated Clerk/Convex test tenants and restore-tested database backups.

## Project Structure

```text
LendLoop/
├── .github/workflows/ci.yml       # Lint, type, test, workflow, and build checks
├── convex/
│   ├── lib/                       # Authorization, validation, and HMAC helpers
│   ├── automation.ts              # Notification actions and reminder records
│   ├── http.ts                    # Signed n8n HTTP boundary
│   ├── loans.ts                   # Borrowing lifecycle and collision rules
│   ├── schema.ts                  # Users, tools, loans, and activity data model
│   ├── tools.ts                   # Public/private listings and ownership rules
│   └── users.ts                   # Clerk sync and admin/trust management
├── docs/adr/                      # Architectural decision records
├── n8n/workflows/                 # Importable notification, reminder, and error flows
├── scripts/                       # Workflow export validation
├── src/app/                       # App Router pages, provider, styles, and health route
├── src/components/                # Public catalog and authenticated dashboard UI
├── Dockerfile                     # Multi-stage, non-root Next.js image
├── docker-compose.yml             # Pinned local n8n service
└── .env.example                   # Complete safe configuration template
```

## Roadmap & Known Limitations

- “Available” means no currently active approved loan; future reservations remain requestable and are checked by exact date overlap on approval.
- Notifications are intentionally logged mocks. The workflow boundary is ready for an email, Slack, or Discord node.
- Local Convex runs in a hosted development deployment, so a public tunnel is needed for it to reach a laptop-hosted n8n webhook.
- n8n static workflow data is suitable for this single-instance demonstration, not a horizontally scaled production deployment.
- The repository has unit tests but no authenticated end-to-end test tenant.

## License & Author

Licensed under the [MIT License](LICENSE).

Built by **Ali Ammar** (`ali.ammar.dev.tech@gmail.com`).
