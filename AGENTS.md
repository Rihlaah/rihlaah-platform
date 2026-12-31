# Rihlaah Platform

> `AGENTS.md` (read by OpenCode) and `CLAUDE.md` (read by Claude Code) are identical copies. Edit both, or diff them before committing.

Multi-tenant pilgrimage booking platform. Dutch-language UI, English code,
American-English column/type names in the DB (`organization`, `pilgrim`,
`trip`, `booking` — never Dutch, never British `organisation`).

## Tech Stack

- **Next.js 16.4.3** (App Router, Turbopack) | React 19.1 | TypeScript 5
- **Tailwind CSS 4** | shadcn/ui (in `src/components/ui/`)
- **Supabase** (auth, DB, storage) via `@supabase/ssr` 0.7 and
  `@supabase/auth-helpers-nextjs` 0.10
- **Stripe** ^20.0.0 (Connect for organizer payouts)
- **Resend** ^6.6.0 (email) + React Email templates
- **Tiptap** 3 (rich text), **Recharts** 3 (charts), **Zod** 4 (validation)
- **pnpm@10.33.0** (do NOT use `npm` or `yarn`)

## Layout

The project lives under `src/`. The legacy root `app/`, `lib/`, `components/`
folders are gone.

```
src/
  app/                     # Next.js App Router
    (auth)/                # login, signup, forgot/reset password
    (public)/              # booking flow, payment pages
    api/                   # 20+ route groups: booking/, auth/, cron/,
                           # internal/, organizer/, webhooks/, ...
    dashboard/organisator/ # organizer panel (admin lives in rihlaah-admin)
  components/              # ui/ (shadcn), booking/, dashboard/, ...
  emails/                  # React Email templates
  hooks/                   # React hooks
  lib/
    auth/, supabase/, email/, helpers/, repositories/,
    services/, storage/, types/, utils/, validations/
    database.ts            # thin barrel; data access lives in repositories/
```

## Commands

All commands run from the sub-repo root with `pnpm`. The most useful subset:

| Command                             | What it does                                           |
| ----------------------------------- | ------------------------------------------------------ |
| `pnpm dev`                          | Alias for `pnpm dev:dev`                               |
| `pnpm dev:ci`                       | Dev server on ambient env, no env file (CI/Playwright) |
| `pnpm dev:dev`                      | Dev server (Turbopack, `:3000`) with `.env.dev`        |
| `pnpm dev:local`                    | Dev server with `.env.localdb`                         |
| `pnpm dev:prod`                     | Dev server with `.env.prod`                            |
| `pnpm dev:staging`                  | Dev server with `.env.staging`                         |
| `pnpm build`                        | Production build (Turbopack)                           |
| `pnpm lint`                         | ESLint, `--max-warnings 0`                             |
| `pnpm lint:fix`                     | ESLint with autofix                                    |
| `pnpm format` / `pnpm format:check` | Prettier                                               |
| `pnpm type-check`                   | `tsc --noEmit`                                         |
| `pnpm check:folders`                | Folder-size limit (Python) + structure ESLint config   |
| `pnpm check:structure`              | Structure-only ESLint config                           |
| `pnpm validate`                     | `lint && type-check && build` (the local pre-PR gate)  |

The `dev:*` scripts inject their env file explicitly (`dotenv -e <file> -- next
dev`, not `node --env-file`: Node 26 rejects `--env-file` once Next forwards it
through `NODE_OPTIONS`) because Next.js only auto-loads `.env` / `.env.local` — `.env.dev`,
`.env.localdb`, `.env.staging` and `.env.prod` are non-standard names. All
`.env*` files are gitignored, so each environment file has to be created
locally before its script will run — `dev:prod` reads `.env.prod`. CI has no
env files at all, so the Playwright web server boots via `dev:ci`, which relies
on the ambient env the workflow injects.

### Tests

| Command                               | Layer                                              |
| ------------------------------------- | -------------------------------------------------- |
| `pnpm test`                           | Vitest (default = all unit/integration/regression) |
| `pnpm test:unit`                      | `tests/unit`                                       |
| `pnpm test:api`                       | `tests/api`                                        |
| `pnpm test:integration`               | `tests/integration`                                |
| `pnpm test:regression`                | `tests/regression`                                 |
| `pnpm test:matcher`                   | Room-matcher Vitest config + MCDC coverage check   |
| `pnpm test:coverage` / `pnpm test:ci` | Coverage + threshold gate                          |
| `pnpm test:e2e`                       | Playwright (full)                                  |
| `pnpm test:smoke`                     | Playwright smoke                                   |
| `pnpm test:perf`                      | k6 load (`tests/perf/scripts/load.js`)             |
| `pnpm test:lhci`                      | Lighthouse CI                                      |

## Key Patterns

- **Supabase client choice:** server-side code uses `supabaseAdmin` (service
  role). Browser components use the anon-key client. **Never** call
  `createClient(URL, SERVICE_ROLE_KEY)` inline in an API route. See
  `.claude/rules/api-supabase.md`.
- **Roles:** `admin`, `organisator`, `guide`, `pilgrim`, `marketer`. Users can
  belong to multiple organizations.
- **Internal/cron routes** under `src/app/api/internal/*` and
  `src/app/api/cron/*` are gated by `ADMIN_SECRET` / `CRON_SECRET` headers.
- **Emails** must use the `sendBranded*` helpers (per-organization branding).
  Do NOT call the legacy `send*` functions directly.
- **API error responses:** never leak `error.message`, `.stack`,
  `rpcError.hint`, `rpcError.details` to the client. See
  `.claude/rules/api-supabase.md`.

## Failed Requests

Every handler under `src/app/api` is exported through
`withFailedRequestLog` (`src/lib/observability/failed-requests/`), with the
route pattern of its file:

```ts
export const POST = withFailedRequestLog('/api/trips/[tripId]', handlePost);
```

A unit test fails when a route does not. The wrapper reports 400, 422 and 5xx
answers and thrown errors: every 5xx goes to Sentry once, 400/422 only when
they repeat, and the redacted request of a 422/5xx goes to the backend's
`failed-request-store`. A shared helper that turns a caught error into a 500
calls `noteRouteError(error)` (`failure-slot.ts`); `apiError` with `error`
already does.

## Environment Variables

Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET`, `CRON_SECRET`,
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`,
`MAIL_SENDER_DOMAIN` (`mail-test.rihlaah.com` on develop and staging, unset in production),
`NEXT_PUBLIC_SITE_URL`.

Optional: `NEXT_PUBLIC_ADMIN_URL` — the admin app (rihlaah-admin) host for
this environment. The login page links to it when an admin account is turned
away; without it the link is hidden. `next.config.ts` also redirects old
`/dashboard/admin/*` bookmarks (307) to `${NEXT_PUBLIC_ADMIN_URL}/dashboard`,
or to `/dashboard` when it is unset at build time — it is read at build time,
so changing it needs a redeploy.

Never use a fallback for a secret (`process.env.X || 'default'`). Throw if
missing. Public `NEXT_PUBLIC_*` may have fallbacks.

## Platform Access Policy

`resolvePlatformAccess` in `src/lib/auth/platform-access.ts` is the single
rule for who may use the platform. Since card #281 an account holding
`admin` — also `admin` + `organizer` — is allowed only through an
`admin_org_sessions` grant: it picks one organization at
`/select-organization` and then acts as that org's organizer. Without a grant
the middleware lets it reach only the picker and `/api/admin-org-session*`.
The grant is read with the caller's own session client
(`current_acting_org_id`), never the service-role client:
`src/lib/auth/acting-context.ts` resolves it for the shared guards
(`trip-auth-guard.ts`, both `organizer-auth.ts`) and
`src/lib/auth/organizer-caller.ts` for services that resolve the caller's own
`users` row. `canActAsOrganizer` still grants nothing to `admin`; an admin
row never becomes an organizer outside the grant path.

Card #186: an account holding `marketer` (and neither `organizer` nor
`admin`) is analytics-only (`isAnalyticsOnlyAccount`). The middleware lets it
open only `/dashboard/organisator/boekingen/analytics` (GET), redirects every
other page there and answers every API route, page POST and server action
with a 403 `analytics-only`. Login lands it on that page and the header shows
only the Analytics link and Uitloggen. The page reads its data through the
`get_booking_analytics_*` RPCs, so the marketer needs no table access.

## CI / Deployment

- `.github/workflows/ci-pr.yml` runs on PRs, all jobs in parallel: quality
  (lint, format-check, type-check, folder-structure), Vitest with coverage +
  room-matcher MCDC, gitleaks + TruffleHog, a diff-aware Semgrep scan
  (`--baseline-commit` = merge base), and osv-scanner.
- Vitest runs two projects: `dom` (jsdom: `*.test.tsx` + `tests/ui/**`) and
  `node` (every other `.ts` test). A `.ts` test that needs a DOM starts with
  `// @vitest-environment jsdom`.
- `ci-develop.yml`, `ci-main.yml`, `ci-staging.yml` run on branch pushes: a
  full-repo Semgrep scan, E2E, smoke, DAST. The cross-org security suite moved
  to `rihlaah-qa` as use cases; run it from there, not from this repo.
- `qa-signoff.yml` (check `QA sign-off`) runs on PRs to `main`: it only warns
  (does not block) when the ticked `All QA use cases passed` box or the evidence
  is missing. Evidence is a screenshot or the rihlaah-qa
  `QA use-case run` summary showing `failed: 0`. Use the
  `?template=promotion.md` PR template for staging → main promotions.
- Cron workflows: `cron-check-abandoned-bookings.yml`, `daily-system-checks.yml`,
  `trigger-reminders.yml`, `update-pilgrim-status-cronjob.yml`.
- Deploy: Vercel.

## Sharp Edges (read these before you waste an hour)

1. **`pnpm` "OOM" during install is almost always a corrupted `node_modules`.**
   Diagnose with `find node_modules -xtype l` (dangling symlinks) before
   bumping Node's heap. Fix is usually `rm -rf node_modules pnpm-lock.yaml`
   then `pnpm install` — but check with the user before deleting the lockfile.
2. **Stripe webhook "Cannot coerce" errors mean the event was delivered to
   the wrong environment.** First check that the event's `booking_id` exists
   in the DB the webhook function is actually connected to. Per-branch
   endpoints or `stripe listen --forward-to <branch-url>` for testing on
   feature branches.
3. **Vercel build attribution requires the right commit author.** When
   committing on the user's behalf use
   `abdr-rihl <abdurrahman@rihlaah.com>` — otherwise the Vercel deployment is
   attributed to the wrong account.
4. **Many `.env*` files exist** (`.env`, `.env.dev`, `.env.staging`,
   `.env.localdb`, `config/.env.*`). Confirm precedence with the user before
   editing — there's no documented single source of truth.
5. **`pnpm overrides` carry CVE patches** — when bumping a dependency, check
   whether it's in the `overrides` block first; removing an override silently
   reintroduces a known vulnerability.

## Branch Naming

See `.claude/rules/feature-development.md`. Always `<prefix>/<kebab-name>`:
`feature/*`, `fix/*`, `hotfix/*`, `refactor/*`, `chore/*`, `docs/*`,
`test/*`, `infra/*`. Base is `dev`; only `hotfix/*` branches from `main`.

## Active Refactor

`docs/refactor/refactor-plan.md` documents the 6-phase production refactor.
Phases 1–4 are done; Phase 5 (architecture) is ongoing.

## Rules

All rules in the root `.claude/rules/` apply here. The most relevant for this
sub-repo: `api-supabase.md`, `components.md`, `testing.md`,
`playwright-workflow.md`, `feature-development.md`, `pr-descriptions.md`,
`clean-code.md`, `migrations.md`.
