# LendLoop

LendLoop is a neighborhood tool-lending board for people who want to borrow what they need and put idle equipment to work.

## Problem & Solution

Useful tools often sit unused while nearby neighbors buy the same equipment for a single job. LendLoop provides a privacy-conscious public catalog, a signed-in lending workflow, role-based moderation, and reliable notification and reminder automation. Convex remains the source of truth; optional n8n workflows receive only the fields required to deliver each notification.

## Features

- Public, real-time list of available tool names and categories with no owner details.
- Clerk authentication with an opt-in protected dashboard.
- Create, edit, and remove owned listings with category, condition, description, and an approximate neighborhood.
- Optionally pin a pickup point with a draggable map marker, manual coordinates, or browser geolocation.
- Owners and approved borrowers can open, copy, or share private pickup directions through Google or Apple Maps.
- Date-range borrowing, collision-safe approvals, declines, and returns.
- Tool availability reflects active and overdue unreturned loans; a future reservation remains available until its start date.
- Dashboard summaries, search, sorting, URL-backed category filters, and dedicated listing and request views.
- Approved loans remain unavailable until returned, including after their end date; future reservations become unavailable when they start.
- Convex-enforced user/admin authorization on every protected function.
- Admin listing removal, complete loan visibility, and Trusted Lender management.
- Native Convex request notifications and daily overdue reminders, with optional signed n8n workflows.
- Claim-before-delivery, idempotent activity, bounded retries for confirmed failures, and recent loan activity.
- Accessible keyboard navigation, clear focus states, responsive layouts, reduced-motion support, and semantic forms.
- Loading skeletons, actionable empty states, and publication confirmation notices.
- Known lending validation errors are shown in forms; unexpected backend errors use a generic message.
- Public privacy policy and terms pages linked from every page footer.
- App-hosted sign-in and sign-up pages with same-origin OAuth callbacks.
- Public canonical metadata, branded social cards, structured website data, XML sitemap, and private-route indexing controls.

## Tech Stack

| Technology     | Version | Why                                                                                                             |
| -------------- | ------: | --------------------------------------------------------------------------------------------------------------- |
| Next.js        |  16.5.1 | Current stable App Router framework with strong React/TypeScript demand and first-class deployment support.     |
| React          |  19.3.1 | Current stable UI runtime with transitions and server-component support.                                        |
| TypeScript     |   6.0.3 | Newest release supported by the pinned Next.js toolchain; strict checks protect backend contracts.              |
| Clerk          |  7.15.0 | Maintained authentication platform with a supported Convex JWT integration.                                     |
| Convex         |  1.51.2 | Reactive database and transactional TypeScript functions make authorization and date collision checks cohesive. |
| Leaflet        |   1.9.4 | Interactive OpenStreetMap maps without an API key or paid map service.                                          |
| n8n            | 2.50.11 | Optional self-hostable workflow engine retained for existing integrations.                                      |
| Vitest         |   5.1.2 | Fast TypeScript-native unit testing with V8 coverage.                                                           |
| Docker Compose |      v2 | Reproducible optional n8n runtime with encrypted persisted credentials.                                         |

PostgreSQL plus a Node API would offer more infrastructure control, but it adds migrations, websocket plumbing, and deployment surface that do not improve this assignment. Temporal would provide stronger long-running workflow guarantees than n8n, but it does not satisfy the required automation stack and is excessive for two short workflows.

## Architecture

```mermaid
flowchart LR
  Browser[Next.js App Router] -->|Clerk session| Clerk[Clerk]
  Browser -->|JWT queries and mutations| Convex[Convex functions and data]
  Browser -->|tiles when an authorized map opens| OSM[OpenStreetMap tile service]
  Clerk -->|JWT issuer and claims| Convex
  Convex -->|scheduled request action| Native[Native Convex delivery]
  Convex -->|daily cron and atomic claim| Native
  Native -->|mock or Resend| Recipient[Lender or borrower]
  Convex -. optional HMAC event .-> RequestFlow[n8n request workflow]
  Schedule[n8n daily schedule] -. optional signed claim .-> Convex
  RequestFlow -. optional email .-> Recipient
  RequestFlow -. terminal error .-> ErrorFlow[n8n error workflow]
  Schedule -. terminal error .-> ErrorFlow
```

Convex mutations enforce all ownership and role checks. A request approval and its overlap check run in one serializable mutation. Listing removal is a soft delete so loan and audit history remain intact. The public catalog, signed-in catalog, admin users, and admin loan history use indexed cursor pages capped at 20 source rows. Category and tool-name search run in Convex indexes; sorting applies to loaded cards. Approved reservation windows are stored on each tool and updated in the same transaction as approval or return, so catalog pages do not query loans per tool. Two one-time scheduled mutations invalidate an open catalog when an approved reservation starts or becomes overdue. Existing listings without a reservation snapshot use one bounded indexed compatibility read until backfilled. Native automation uses scheduled actions, a daily cron, and atomic delivery claims. Existing development deployments with an n8n webhook retain n8n mode unless `AUTOMATION_PROVIDER=convex` is set. The optional signed n8n boundary is documented in [ADR 0001](docs/adr/0001-signed-automation-boundary.md).

The old catalog and admin-user query names remain available as bounded 20-item arrays during deployment. The updated UI calls their new paginated `*Page` counterparts. The old dashboard admin history also remains bounded to its latest 20 loans until the updated UI is deployed. This allows the Convex update, backfill, and Vercel update to run in that order without breaking the currently deployed client.

Private pickup pins are stored with a listing but omitted from public and authenticated catalog responses. `tools.privateLocation` reads the pin only for the owner or a borrower with a currently approved, unreturned request; an administrator role alone gives no pin access. Listing edits validate finite latitude and longitude within geographic bounds. Opening a pin loads a client-only Leaflet map and OpenStreetMap tiles on demand. The map provider sees ordinary tile request data, including the tile area and IP address. Google and Apple Maps receive coordinates only when a person follows those links. The browser asks for geolocation permission only when the user presses the location button. No map API key or environment variable is required.

## Prerequisites

- Node.js 22.16.0
- npm 10.9.2
- Docker Desktop 4.x with Docker Compose v2 (only for optional local n8n)
- A Clerk application with the Convex integration enabled
- A Convex account and development deployment
- A public HTTPS tunnel only when a hosted Convex action must call optional laptop-hosted n8n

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

Activate the error handler first, then the two primary workflows. Set a Resend API key and verified `EMAIL_FROM` before activation; workflow runs fail visibly when delivery is not configured. Local n8n must be reachable at the public HTTPS URL configured in `N8N_REQUEST_WEBHOOK_URL`; the daily workflow can call the hosted `CONVEX_SITE_URL` directly. The Compose service binds n8n to loopback only, persists encrypted state in a named volume, and enables only the `crypto` built-in required by the signature nodes.

### Update an existing overdue workflow

1. Deploy the matching Convex functions with `npx convex dev --once` against the intended development deployment. This adds the signed claim endpoint without deleting loan or activity data.
2. In n8n, open the **existing** “LendLoop - Daily Overdue Reminders” workflow. Record its workflow ID from the editor URL, pause its schedule, and export its current JSON as a backup.
3. In that same editor, select and remove the old canvas nodes, then use the editor's **Workflow → Import JSON** menu to load `n8n/workflows/overdue-reminders.json`. Confirm the editor URL still has the original workflow ID and there is one schedule trigger. Do not import through the workflow list, which would create another workflow.
4. Save and publish the existing workflow, then reactivate its schedule. Confirm only the original workflow is active and inspect its next execution and Convex activity before leaving it unattended.

The claim is atomic per existing `overdue:<loanId>:<UTC day>` key. Only a granted claim sends an email. The email provider receives the same idempotency key. A confirmed HTTP delivery failure is recorded as `failed` and can be claimed on a later run; a claimed event with an unknown outcome remains blocked for manual reconciliation. Reconcile an ambiguous claim against the provider's delivery log before retrying. A missing borrower email also leaves a visible failed execution requiring manual resolution.

## Configuration

Copy `.env.example` to `.env.local`. Never commit the populated file.

| Variable                                          | Runtime      | Purpose                                          | Example                                            | Required    |
| ------------------------------------------------- | ------------ | ------------------------------------------------ | -------------------------------------------------- | ----------- |
| `NEXT_PUBLIC_CONVEX_URL`                          | Next.js      | Convex client deployment URL                     | `https://calm-otter-123.convex.cloud`              | Yes         |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`               | Next.js      | Public Clerk browser key                         | `pk_test_...`                                      | Yes         |
| `NEXT_PUBLIC_CLERK_PROXY_URL`                     | Next.js      | Clerk Frontend API proxy on the production site  | `https://lendloop-community.vercel.app/__clerk`    | Production  |
| `CLERK_SECRET_KEY`                                | Next.js      | Clerk server credential                          | `sk_test_...`                                      | Yes         |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL`                   | Next.js      | App-hosted sign-in path                          | `/sign-in`                                         | Production  |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL`                   | Next.js      | App-hosted sign-up path                          | `/sign-up`                                         | Production  |
| `NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL` | Next.js      | Destination after sign-in without a return URL   | `/dashboard`                                       | Production  |
| `NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL` | Next.js      | Destination after sign-up without a return URL   | `/dashboard`                                       | Production  |
| `SUPPORT_EMAIL`                                   | Next.js      | Contact shown on public privacy and terms pages  | `pheonix666999@gmail.com`                          | No          |
| `GOOGLE_SITE_VERIFICATION`                        | Next.js      | Optional Search Console HTML verification token  | Copy the token from Search Console                 | No          |
| `CLERK_JWT_ISSUER_DOMAIN`                         | Convex       | Frontend API URL of the existing Clerk instance  | Copy from Clerk Convex integration                 | Yes         |
| `ADMIN_USER_IDS`                                  | Convex       | Comma-separated Clerk subjects promoted to admin | `user_2abc...`                                     | No          |
| `AUTOMATION_PROVIDER`                             | Convex       | `convex` or `n8n`; existing webhook implies n8n  | `convex`                                           | No          |
| `EMAIL_DELIVERY_MODE`                             | Convex       | `mock` or `resend`; mock is explicitly logged    | `mock`                                             | No          |
| `RESEND_API_KEY`                                  | Convex + n8n | Transactional email API bearer key               | `re_...`                                           | Resend only |
| `EMAIL_FROM`                                      | Convex + n8n | Verified sender address                          | `LendLoop <notifications@example.com>`             | Resend only |
| `N8N_REQUEST_WEBHOOK_URL`                         | Convex       | Optional n8n request webhook                     | `https://n8n.example.com/webhook/lendloop-request` | n8n only    |
| `AUTOMATION_HMAC_SECRET`                          | Convex + n8n | Shared HMAC key, minimum 32 random bytes         | generated secret                                   | n8n only    |
| `N8N_ENCRYPTION_KEY`                              | n8n          | Encrypts stored n8n credentials                  | distinct generated key                             | n8n only    |
| `N8N_HOST`                                        | n8n          | n8n host name                                    | `localhost`                                        | n8n only    |
| `N8N_PROTOCOL`                                    | n8n          | External protocol                                | `http`                                             | n8n only    |
| `WEBHOOK_URL`                                     | n8n          | Base URL used to register webhooks               | `https://n8n.example.com/`                         | n8n only    |
| `CONVEX_SITE_URL`                                 | n8n          | Convex HTTP Actions origin                       | `https://calm-otter-123.convex.site`               | n8n only    |
| `GENERIC_TIMEZONE`                                | n8n          | Daily schedule timezone                          | `Asia/Karachi`                                     | n8n only    |
| `N8N_DOMAIN`                                      | n8n host     | Permanent HTTPS hostname                         | `n8n.example.com`                                  | Production  |
| `POSTGRES_PASSWORD`                               | n8n host     | Private PostgreSQL password                      | distinct generated password                        | Production  |

Generate secrets locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Set Convex variables with `npx convex env set`; Convex does not read the Next.js `.env.local` file.

## Usage

1. Visit `/` to see available tool names and categories.
   The public `/privacy` and `/terms` pages are linked in the footer and require no account.
2. Select **Sign In to Lend or Borrow** to open `/sign-in` on the same site. New members can use `/sign-up`; both pages support Clerk's configured sign-in methods.
3. Open **My Listings → List a Tool** to publish equipment. Enter an approximate neighborhood, not a residential address. Successful publication closes the form and shows a confirmation; a failed submission keeps the entered values for correction.
4. Open **All Tools**, choose **Request to Borrow**, and submit an inclusive date range of up to 30 days.
   Search matches tool names; category filters apply server-side. **Load more tools** fetches the next page. Sorting rearranges loaded cards only.
5. The owner handles it under **Incoming**. Approval is rejected if another approved loan overlaps.
6. Either participant can mark an approved loan returned.
7. Admins can remove any inactive listing and manage Trusted Lender status below the dashboard.
   Admin neighbors and loan history load 20 records at a time.

Routes:

| Route                         | Access    | Purpose                                     |
| ----------------------------- | --------- | ------------------------------------------- |
| `/`                           | Public    | Privacy-minimized catalog and Clerk sign-in |
| `/dashboard`                  | Signed in | Tool, request, incoming, and admin views    |
| `/api/health`                 | Public    | Stateless web health check                  |
| `/automation/overdue`         | HMAC only | Minimal overdue-loan feed for n8n           |
| `/automation/reminders/claim` | HMAC only | Atomic claim before reminder delivery       |
| `/automation/reminders`       | HMAC only | Claimed reminder delivery result write-back |

## Security & Data Minimization

- Convex functions derive identity from verified Clerk JWTs; client-supplied owner IDs and roles are never trusted.
- Admin membership is checked against Clerk subject IDs in a server-only Convex environment variable on each protected request, so removing an ID revokes privileges without waiting for account sync. It does not use editable profile metadata or email.
- Public queries return only `_id`, name, and category. Notification payloads contain only recipient routing, tool name, dates, and status.
- Private pickup coordinates never enter catalog or automation payloads. A dedicated Convex query checks owner or approved-borrower access on every read and revokes borrower access after return.
- Cross-system messages use HMAC-SHA-256 over timestamp, method, path, and exact body. Receivers reject requests older than 5 minutes.
- Reminder and notification effects have deterministic idempotency keys. Atomic claims block duplicate reminder delivery, and duplicate write-backs do not insert activity.
- Workflow exports contain no credentials. n8n reads secrets from its environment and encrypts persisted settings with a distinct key.
- User text is normalized and length-limited at the Convex boundary. Enumerations and IDs use Convex validators.
- Security headers disable framing, MIME sniffing, camera and microphone access, and permissive referrer behavior. Geolocation is restricted to this origin and requested only after a user clicks the location button.
- Removed listings are retained as soft-deleted records to preserve loan history and audit context.
- The reservation snapshot contains loan IDs and dates only on the server; catalog responses do not expose it.

## Search Visibility

The public home page, privacy policy, and terms page have distinct titles, descriptions, canonicals, and social metadata on the production hostname. The home page includes `WebSite` structured data and streams its first public catalog page from Convex into HTML; the client then continues with live pagination. The social image is generated at build time. Existing text-based hero art and system fonts avoid image downloads and font layout shifts. Leaflet styles and scripts load only with the authorized map component.

`/sitemap.xml` lists only the three public pages. `/robots.txt` blocks API and Clerk proxy paths. Dashboard and authentication pages remain crawlable so bots can read their `noindex` metadata and `X-Robots-Tag` headers; Vercel preview deployments emit a site-wide `noindex` header. These directives do not replace authentication. The canonical hostname is `https://lendloop-community.vercel.app`; update `src/lib/seo.ts` if the public hostname changes.

After deployment, add a **URL-prefix** property for `https://lendloop-community.vercel.app/` in Google Search Console. For HTML-tag verification, copy only the token content into the Production `GOOGLE_SITE_VERIFICATION` environment variable and redeploy; then complete verification in Search Console. Submit `https://lendloop-community.vercel.app/sitemap.xml` in the Sitemaps report and inspect the home page URL for indexing errors. A submitted sitemap does not guarantee indexing. Do not add the token to source control.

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

The native production path uses Vercel, Clerk, and Convex only. It requires no n8n host, Docker, tunnel, or HMAC secret. `EMAIL_DELIVERY_MODE=mock` records an explicitly labelled mock notification without sending email. Optional Resend delivery requires its API key and a verified sender. Native actions claim before delivery, and retry only confirmed provider failures with the same idempotency key; uncertain transport outcomes remain claimed for manual reconciliation.

**Existing Clerk production instance:** Keep the instance configured for `lendloop-community.vercel.app`. [Clerk's Vercel migration guide](https://clerk.com/docs/guides/development/migrating/vercel) explicitly accepts a project's `*.vercel.app` address, while noting that features such as the Account Portal may not work on it. The Clerk Dashboard has supplied `https://lendloop-community.vercel.app/__clerk` as its production proxy URL and requires no DNS records for this setup. Set `NEXT_PUBLIC_CLERK_PROXY_URL` to that exact URL in Vercel Production. The `CLERK_JWT_ISSUER_DOMAIN` value is the separate **Frontend API URL** displayed by the same Clerk instance's Convex integration, never the `/__clerk` proxy URL. The app's proxy runs on the configured proxy hostname; localhost remains direct.

Authentication is hosted by the app at `/sign-in` and `/sign-up`, with Clerk's optional catch-all routes handling OAuth callbacks on the same host. `/dashboard` remains protected; direct visits to either authentication page fall back to `/dashboard` after success. A request redirected from a protected page can return to that page. Do not set force redirects, which would discard that return URL. [Clerk's custom-page](https://clerk.com/docs/nextjs/guides/development/custom-sign-up-page) and [redirect](https://clerk.com/docs/guides/development/customize-redirect-urls) guides describe this setup.

1. In the existing Clerk production instance, confirm the proxy URL `https://lendloop-community.vercel.app/__clerk`, activate its Convex integration, and configure allowed redirects for the same Vercel hostname. Confirm the application/home URL is `https://lendloop-community.vercel.app`, and Google is enabled under **SSO connections** with production OAuth credentials. Remove any custom Account Portal sign-in/sign-up links from external navigation; use `https://lendloop-community.vercel.app/sign-in` and `/sign-up` instead. Current Clerk SDK redirect paths are configured in the application, not through the Dashboard's old Paths redirect settings. Copy its Frontend API URL and live keys. The built-in `frontendApiProxy` option handles proxy headers and forwarding, and `src/proxy.ts` includes the required `/__clerk/:path*` matcher. [Clerk proxy requirements](https://clerk.com/docs/guides/dashboard/dns-domains/proxy-fapi) and [Convex issuer requirements](https://docs.convex.dev/auth/clerk) describe the separate proxy and issuer values.
2. Create a separate Convex production deployment. After reviewing the target, set the following production variables, substituting the actual Clerk Frontend API URL:

   ```powershell
   npx convex env set CLERK_JWT_ISSUER_DOMAIN "https://<production-clerk-frontend-api>" --prod
   npx convex env set AUTOMATION_PROVIDER convex --prod
   npx convex env set EMAIL_DELIVERY_MODE mock --prod
   npx convex env get CLERK_JWT_ISSUER_DOMAIN --prod
   # Optional: npx convex env set ADMIN_USER_IDS "user_..." --prod
   ```

   For live email, verify a sender with [Resend](https://resend.com/docs/dashboard/domains/introduction), then set these values before switching mode:

   ```powershell
   npx convex env set RESEND_API_KEY --prod
   npx convex env set EMAIL_FROM "LendLoop <notifications@your-owned-domain>" --prod
   npx convex env set EMAIL_DELIVERY_MODE resend --prod
   ```

   The `RESEND_API_KEY` command prompts for its value, keeping it out of shell history. Deploy backend code only after reviewing the target: `npx convex deploy`. The application uses Convex scheduled functions for request/status events and a daily UTC cron for overdue loans.

3. In the Vercel **Production** environment, set `NEXT_PUBLIC_CONVEX_URL` to the production `.convex.cloud` URL, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` from the same existing Clerk production instance, and `NEXT_PUBLIC_CLERK_PROXY_URL` to `https://lendloop-community.vercel.app/__clerk`. The following CLI commands prompt for values so credentials are not stored in shell history:

   ```powershell
   vercel link
   vercel env add NEXT_PUBLIC_CONVEX_URL --environment production
   vercel env add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY --environment production
   vercel env add CLERK_SECRET_KEY --environment production --sensitive
   vercel env add NEXT_PUBLIC_CLERK_PROXY_URL --environment production
   vercel env add NEXT_PUBLIC_CLERK_SIGN_IN_URL --environment production
   vercel env add NEXT_PUBLIC_CLERK_SIGN_UP_URL --environment production
   vercel env add NEXT_PUBLIC_CLERK_SIGN_IN_FALLBACK_REDIRECT_URL --environment production
   vercel env add NEXT_PUBLIC_CLERK_SIGN_UP_FALLBACK_REDIRECT_URL --environment production
   ```

   Enter `/sign-in`, `/sign-up`, `/dashboard`, and `/dashboard`, respectively, for the last four prompts. If any variable already exists, edit its Production value in Vercel Project Settings → Environment Variables rather than creating a second entry. Keep the existing proxy URL and keys. Production changes take effect on a new Vercel deployment.

   Do not put production proxy or keys in Development or Preview. After configuring both services, deploy in this order:

   ```powershell
   npx convex deploy
   npx convex run tools:backfillApprovedReservations '{}' --prod
   vercel deploy --prod
   ```

   Verify `/__clerk/v1/client`, public `/sign-in` and `/sign-up`, Google OAuth returning through a same-origin callback, a protected dashboard load and return after sign-in, one request, reminder activity, and `/api/health` over HTTPS. This checkout does not verify the live Clerk Dashboard or OAuth flow.
   The backfill patches existing tool records in batches of 20 and schedules the remaining batches. Run it only after checking the production target and approving that data change. It is idempotent: tools with snapshots are skipped. Before backfill completes, legacy catalog pages use a single indexed read capped at 1,000 approved loans; reaching that cap fails visibly rather than showing incorrect availability.

To retain n8n as the optional provider, set `AUTOMATION_PROVIDER=n8n`, `N8N_REQUEST_WEBHOOK_URL`, and `AUTOMATION_HMAC_SECRET` on that Convex deployment, plus the same HMAC secret on n8n. The daily native cron becomes a no-op in n8n mode. Existing development deployments with a webhook URL continue using n8n if `AUTOMATION_PROVIDER` is unset; their data and workflow IDs are unchanged. The exported n8n workflows and optional Compose files remain available for a separately hosted instance.

No production deployment or email delivery is implied by a local build. Each service must be verified after credentials and domains are configured.

### Further Hardening

- If using optional n8n at scale, run it in queue mode with PostgreSQL and Redis, encrypted backups, and durable replay keys.
- Add email bounce monitoring, unsubscribe handling where applicable, and redacted structured logs.
- For optional n8n, restrict its editor and rotate HMAC keys with overlap; add per-user mutation rate limits.
- Add Clerk organization or neighborhood membership, invitation verification, moderation reporting, and explicit retention/deletion policies.
- Add OpenTelemetry traces, Convex/n8n alerting, uptime checks, Sentry, and dashboards for latency, workflow failures, and reminder delivery.
- Add Playwright browser tests against isolated Clerk/Convex test tenants and restore-tested database backups.

## Project Structure

```text
LendLoop/
├── .github/workflows/ci.yml       # Lint, type, test, workflow, and build checks
├── convex/
│   ├── lib/                       # Authorization, validation, and HMAC helpers
│   ├── automation.ts              # Notification dispatch and optional n8n records
│   ├── nativeAutomation.ts        # Native email delivery and atomic claims
│   ├── crons.ts                    # Daily overdue scan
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
├── docker-compose.prod.yml        # Optional persistent HTTPS n8n host
├── ops/Caddyfile                  # Reverse proxy and automatic TLS
├── .env.example                   # Development configuration template
└── .env.production.example        # Native production configuration template
```

## Roadmap & Known Limitations

- “Available” excludes any overdue unreturned loan; future reservations remain requestable and are checked by exact date overlap on approval.
- Transactional email requires a verified sender and API key. Email provider delivery has not been live-tested without those credentials.
- Optional laptop-hosted n8n needs a public tunnel for hosted Convex to reach its webhook; native production does not.
- Production workflow idempotency uses provider keys and Convex atomic reminder claims. An ambiguous email result still needs provider-log reconciliation before retry.
- The repository has unit tests but no authenticated end-to-end test tenant.
- Public pages may contain fewer than 20 visible tools when reserved listings occupy part of a source page; use **Load more tools** to continue. Name search uses Convex text search, so it matches indexed terms rather than arbitrary substrings or descriptions. Catalog sorting applies to loaded pages only.
- Borrower/lender request history remains an indexed per-user complete read; it should be paginated before individual accounts accumulate large histories. Reservation snapshots grow with future approved loans, so unusually long reservation histories need a size policy. Production Convex usage and browser layouts still require live verification.
- Unexpected page-query failures show a retry screen without exposing backend error details.
- Pickup maps depend on OpenStreetMap tile availability and its public tile usage policy; a dedicated tile provider or self-hosted tiles would be needed if traffic grows. Native share requires browser support; copyable links remain available. Exact pins are visible to approved borrowers until the loan is marked returned, so lenders should choose a safe handoff point.

## License & Author

Licensed under the [MIT License](LICENSE).

Built by **Ali Ammar** (`ali.ammar.dev.tech@gmail.com`).
