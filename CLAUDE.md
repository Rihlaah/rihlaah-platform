# Rihlaah Web

Multi-tenant pilgrimage booking platform. Dutch-language UI, English code.

## Tech Stack

Next.js 15.5.4 (App Router, Turbopack) | React 19 | TypeScript 5 | Tailwind CSS 4
Supabase (auth, DB, storage, edge functions) | Stripe (payments) | Resend (email)

## Commands

```bash
pnpm dev              # Start dev server (Turbopack)
pnpm build            # Production build
pnpm start            # Start production server
```

## Architecture

```
app/                  # Next.js App Router — pages + 64 API routes
  (auth)/             # Login, signup, password reset
  (public)/           # Public booking flow, payment pages
  dashboard/admin/    # Admin panel
  dashboard/organisator/  # Organizer panel
  api/                # API routes (booking, auth, admin, cron, internal, webhooks)
components/           # 42 React components (ui/, booking/, dashboard/)
lib/                  # Core logic
  database.ts         # !! GOD FILE — 7500+ lines, being split into repositories/
  email.ts            # 988 lines, 14 email functions
  types.ts            # All TypeScript types (615 lines)
  supabaseClient.ts   # Browser client (anon key)
  supabaseAdminClient.ts  # Server client (service role)
  auth.ts, authUtils.ts, roleUtils.ts
  actions/            # Server Actions
emails/               # 11 React Email templates
supabase/functions/   # 19 Supabase Edge Functions
```

## Key Patterns

- **Supabase admin client**: Use `lib/supabaseAdminClient.ts` for server-side. Never use `lib/supabaseClient.ts` (browser client) in API routes or server code.
- **API routes**: POST for mutations, GET for reads. Auth via middleware (cookie-based JWT). Internal routes (`/api/internal/*`, `/api/cron/*`) use `ADMIN_SECRET` / `CRON_SECRET` headers.
- **Roles**: `admin`, `organisator`, `guide`, `pilgrim`. Multi-org support — users can belong to multiple organizations.
- **Payments**: Stripe (ideal, bancontact, creditcard) + cash. Deposit vs full payment. Stripe Connect for organizer payouts.
- **Emails**: Branded per organization. Use `sendBranded*` functions (not legacy `send*` functions).
- **Dutch naming in DB/types**: `organisatie`, `pelgrim`, `reis`, `boeking`. English in code logic.

## Environment Variables

Required: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_SECRET`, `CRON_SECRET`, `STRIPE_SECRET_KEY`, `RESEND_API_KEY`, `NEXT_PUBLIC_SITE_URL`

## Active Refactor

See `docs/refactor-plan.md` for the 6-phase production refactor plan (security, tooling, test infrastructure, OTAP/CI-CD, architecture, testing & hardening). The project is moving to a `src/` folder structure. Phase ordering is risk-mitigated: the architecture refactor (Phase 5) happens after CI, OTAP, and test scaffolding are in place.

## Rules

All rules in `.claude/rules/` are mandatory. Read `clean-code.md` before writing any code.
