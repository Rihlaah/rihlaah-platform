# Rihlaah-Web: Production-Grade Refactor Plan

## Context

**Why this change is needed:** The rihlaah-web application is a working MVP for a pilgrimage booking platform (Next.js 15, Supabase, Stripe, Resend) built by a developer with limited experience. While functional, it has critical security vulnerabilities (hardcoded secret fallbacks, error detail leakage), a 264KB god file (`lib/database.ts`), zero test infrastructure, no linting, no CI/CD pipeline, and architectural patterns that won't survive production scale. The project's own `.claude/rules/clean-code.md` rules are not being followed.

**Intended outcome:** A secure, maintainable, testable, production-grade codebase with enforced quality gates, proper separation of concerns, and a CI/CD pipeline — all without breaking the existing working functionality.

---

## Target Folder Structure (`src/` based)

Migrate from flat `app/lib/components/` at root to a `src/` directory:

```
rihlaah-web/
├── src/
│   ├── app/                          # Next.js App Router (pages + API routes)
│   │   ├── (auth)/                   # Auth pages (login, signup, forgot-password, reset-password)
│   │   ├── (public)/                 # Public pages (book, pay, booking success/cancel)
│   │   ├── dashboard/
│   │   │   ├── admin/                # Admin dashboard pages
│   │   │   └── organisator/          # Organizer dashboard pages
│   │   ├── api/
│   │   │   ├── auth/
│   │   │   ├── booking/
│   │   │   ├── admin/
│   │   │   ├── organizer/
│   │   │   ├── trips/
│   │   │   ├── pilgrims/
│   │   │   ├── guides/
│   │   │   ├── upload/
│   │   │   ├── cron/
│   │   │   ├── internal/
│   │   │   └── webhooks/
│   │   ├── auth/callback/
│   │   ├── layout.tsx
│   │   └── page.tsx
│   │
│   ├── components/                   # Shared UI components
│   │   ├── ui/                       # shadcn/ui primitives (Button, Card, Input, etc.)
│   │   ├── layout/                   # Layout components (Sidebar, Header, Footer)
│   │   ├── booking/                  # Booking-specific components
│   │   ├── dashboard/                # Dashboard-specific components
│   │   └── common/                   # Shared composites (DataTable, StatusBadge, etc.)
│   │
│   ├── lib/                          # Core application logic
│   │   ├── supabase/                 # Supabase client management (SINGLE SOURCE OF TRUTH)
│   │   │   ├── admin.ts              # Service-role client (singleton)
│   │   │   ├── browser.ts            # Browser client (anon key, cookies)
│   │   │   ├── server.ts             # Server component client factory
│   │   │   └── index.ts
│   │   │
│   │   ├── repositories/             # Data access layer (one file per domain)
│   │   │   ├── organization.repository.ts
│   │   │   ├── organizer.repository.ts
│   │   │   ├── user.repository.ts
│   │   │   ├── subscription.repository.ts
│   │   │   ├── trip.repository.ts
│   │   │   ├── pilgrim.repository.ts
│   │   │   ├── guide.repository.ts
│   │   │   ├── group.repository.ts
│   │   │   ├── room.repository.ts
│   │   │   ├── booking.repository.ts
│   │   │   ├── trip-settings.repository.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── services/                 # Business logic layer
│   │   │   ├── booking.service.ts
│   │   │   ├── payment.service.ts
│   │   │   ├── room-assignment.service.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── email/                    # Email service (one file per template)
│   │   │   ├── client.ts             # Resend client + logEmailToDB helper
│   │   │   ├── booking-confirmation.ts
│   │   │   ├── booking-cancellation.ts
│   │   │   ├── account-activation.ts
│   │   │   ├── password-reset.ts
│   │   │   ├── invoice.ts
│   │   │   ├── payment-receipt.ts
│   │   │   ├── payment-reminder.ts
│   │   │   ├── profile-reminder.ts
│   │   │   ├── guide-activation.ts
│   │   │   ├── guide-added.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── validations/              # Zod schemas for all API inputs
│   │   │   ├── booking.schema.ts
│   │   │   ├── pilgrim.schema.ts
│   │   │   ├── trip.schema.ts
│   │   │   ├── organization.schema.ts
│   │   │   ├── auth.schema.ts
│   │   │   ├── common.schema.ts
│   │   │   └── index.ts
│   │   │
│   │   ├── actions/                  # Next.js Server Actions (keep existing structure)
│   │   │   ├── booking.ts
│   │   │   ├── branding.ts
│   │   │   ├── finance.ts
│   │   │   ├── guides.ts
│   │   │   ├── invoice.ts
│   │   │   ├── pilgrims.ts
│   │   │   ├── validate-discount.ts
│   │   │   └── organizer/
│   │   │
│   │   ├── helpers/                  # Pure utility functions
│   │   │   ├── api-error.ts          # Centralized safe error responses
│   │   │   ├── api-validation.ts     # Zod validation wrapper for routes
│   │   │   ├── rate-limit.ts         # Rate limiting utility
│   │   │   ├── role-utils.ts
│   │   │   ├── trip-utils.ts
│   │   │   └── utils.ts
│   │   │
│   │   ├── storage/                  # Client-side storage utilities
│   │   │   ├── role-storage.ts
│   │   │   └── organisation-storage.ts
│   │   │
│   │   ├── constants/                # Static data
│   │   │   ├── branding.ts
│   │   │   ├── countries.ts
│   │   │   ├── nationalities.ts
│   │   │   └── medical-conditions.ts
│   │   │
│   │   └── types/                    # TypeScript type definitions
│   │       ├── database.types.ts     # Supabase-generated types (future)
│   │       ├── booking.types.ts
│   │       ├── organization.types.ts
│   │       ├── trip.types.ts
│   │       ├── pilgrim.types.ts
│   │       ├── subscription.types.ts
│   │       └── index.ts
│   │
│   ├── emails/                       # React Email templates (unchanged)
│   │   ├── EmailLayout.tsx
│   │   ├── BookingConfirmationEmail.tsx
│   │   ├── AccountActivationEmail.tsx
│   │   ├── PasswordResetEmail.tsx
│   │   ├── InvoiceEmail.tsx
│   │   ├── BookingCancellationEmail.tsx
│   │   ├── PaymentReceiptEmail.tsx
│   │   ├── ProfileCompletionReminderEmail.tsx
│   │   ├── PaymentReminderEmail.tsx
│   │   └── GuideAddedEmail.tsx
│   │
│   └── middleware.ts                 # Next.js middleware
│
├── supabase/                         # Supabase config + edge functions (stays at root)
│   ├── functions/
│   ├── migrations/
│   └── config.toml
│
├── e2e/                              # Playwright E2E tests
├── public/                           # Static assets (stays at root)
├── docs/                             # Analysis, planning, documentation
├── sql/                              # SQL scripts (moved from root)
│   ├── migrations/
│   ├── debug/
│   └── fixes/
│
├── .github/workflows/                # CI/CD + existing cron workflows
├── .claude/                          # Claude rules, agents, skills
│
├── next.config.ts
├── tsconfig.json                     # Update paths: "@/*" -> "./src/*"
├── package.json
├── eslint.config.mjs
├── .prettierrc
├── .prettierignore
├── .gitleaks.toml
├── .env.example
├── vitest.config.ts
├── playwright.config.ts
└── .husky/
    └── pre-commit
```

**Key design decisions:**
- `repositories/` = data access only (Supabase queries, no business logic)
- `services/` = business logic only (orchestration, validation, calculations)
- `helpers/` = pure utility functions (no side effects, no DB calls)
- `types/` = split from single 615-line `types.ts` into domain files
- `validations/` = Zod schemas separated from business logic
- `supabase/` = single source of truth for all client creation (eliminates 30+ duplicate instantiations)

---

## PHASE 1: SECURITY FIXES (Days 1-5)

**Risk: HIGH | Dependencies: None | Must be done first**

### Problems
| ID | Severity | Issue | Location |
|----|----------|-------|----------|
| S1 | CRITICAL | Hardcoded admin secret fallback `'internal-secret-key-change-in-production'` | 11 files (see below) |
| S2 | HIGH | Error details (`error.message`, `rpcError.details`, `error.stack`) returned to client in 500 responses | 30+ API routes |
| S3 | HIGH | No security headers (CSP, HSTS, X-Frame-Options) | `next.config.ts` |
| S4 | MEDIUM | Debug/test pages accessible in production | 4 files |
| S5 | MEDIUM | No rate limiting on any API routes | All 64 routes |
| S6 | MEDIUM | 25MB server action body size limit (abuse vector) | `next.config.ts` |
| S7 | LOW | No `.env.example` documenting required variables | Missing file |
| S8 | LOW | 1000+ debug console.log statements logging sensitive data | Throughout |

### Execution Order

**1.1 Remove hardcoded secret fallbacks (S1)**
Files to modify (change `|| 'internal-secret-key-change-in-production'` to throw if missing):
- `lib/actions/booking.ts`
- `app/(public)/booking/success/page.tsx`
- `app/api/internal/send-booking-confirmation/route.ts`
- `app/api/internal/send-payment-receipt/route.ts`
- `app/api/internal/send-payment-reminder/route.ts`
- `app/api/internal/send-profile-reminder/route.ts`
- `supabase/functions/webhook-stripe/index.ts`
- `supabase/functions/organizer-payment-create/index.ts`
- `supabase/functions/cron-payment-reminders/index.ts`
- `supabase/functions/cron-reminders/index.ts`

**1.2 Create centralized API error helper**
New file: `lib/api-error.ts` -- safe error responses that never leak internals. Then replace error detail exposure in all API routes, starting with highest-traffic: `booking/create`, `booking/checkout`, `admin/finance`.

**1.3 Add security headers**
Modify `next.config.ts` -- add `headers()` with CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy. CSP must allow Stripe, Supabase, and inline styles (Tailwind).

**1.4 Remove debug/test pages (S4)**
Delete: `app/debug-user/`, `app/test-amadeus-schedule/`, `app/api/test-documents/`, `app/api/test-email/`

**1.5 Reduce body size limit (S6)** -- `25mb` -> `4mb` in `next.config.ts`

**1.6 Add rate limiting (S5)** -- Create `lib/rate-limit.ts`, apply to public routes (booking, auth, checkout)

**1.7 Create `.env.example` (S7)** -- Document all 10+ required env vars

**1.8 Set up Gitleaks** -- Add `.gitleaks.toml` + GitHub Actions workflow. Run one-time history scan.

---

## PHASE 2: TOOLING & DEVELOPER EXPERIENCE (Days 6-8)

**Risk: LOW | Dependencies: Phase 1 complete**

### Problems
- No ESLint configuration at all
- No Prettier config file (only in devDependencies)
- No `lint`, `format`, `type-check`, or `test` scripts in `package.json`
- No Husky/lint-staged for pre-commit hooks
- Two date libraries (`date-fns` AND `dayjs`) for same purpose

### Execution Order

**2.1 ESLint setup**
Install: `eslint`, `@typescript-eslint/*`, `eslint-config-next`, `eslint-plugin-react`, `eslint-plugin-react-hooks`
Create `eslint.config.mjs` with rules aligned to `clean-code.md`:
- `max-lines-per-function: ["warn", { max: 50 }]` (warn first, not error)
- `max-params: ["warn", 3]`
- `no-console: ["warn", { allow: ["error"] }]`
- `@typescript-eslint/no-explicit-any: "warn"`
- `complexity: ["warn", 10]`

**2.2 Prettier setup**
Create `.prettierrc` + `.prettierignore`. Install `prettier-plugin-tailwindcss`.

**2.3 Package.json scripts**
Add: `lint`, `lint:fix`, `format`, `format:check`, `type-check`, `test`, `test:coverage`, `test:e2e`, `validate`

**2.4 Husky + lint-staged**
Install and configure. Pre-commit: `eslint --fix` + `prettier --write` on staged `.ts/.tsx` files. Block commits that fail linting.

**2.5 Consolidate date library**
Keep `dayjs` (used in 3 files, lighter). Replace `date-fns` usage in 1 file (`app/dashboard/organisator/page.tsx`). Remove `date-fns` from dependencies.

**2.6 Initial format pass**
Run `pnpm format` once to establish baseline. Commit as standalone formatting commit.

---

## PHASE 3: ARCHITECTURE REFACTOR (Days 9-25)

**Risk: MEDIUM-HIGH | Dependencies: Phase 1 + 2 complete**

This is the largest phase. Broken into 6 sub-phases, each leaving the app in a working state.

### Problems
| Issue | Impact |
|-------|--------|
| `lib/database.ts` -- 264KB, 7500+ lines, ALL DB operations in one file | Unmaintainable, untestable |
| `lib/email.ts` -- 988 lines with duplicate legacy + branded functions | Code duplication, 14 exports |
| Supabase admin client created in 30+ separate files | Inconsistent, no single source of truth |
| `lib/database.ts` imports browser client but runs server-side | Potential auth issues |
| API routes mix validation + business logic + data access + error handling | Untestable, violates SRP |
| Zod installed but unused in API routes (manual validation everywhere) | Inconsistent, error-prone |
| No `src/` directory -- flat structure at root | Poor organization |

### Sub-phase 3A: `src/` Migration + Supabase Client Centralization (Days 9-11)

1. Create `src/` directory structure
2. Move `app/`, `components/`, `lib/`, `emails/`, `middleware.ts` into `src/`
3. Update `tsconfig.json` path alias: `"@/*": ["./src/*"]`
4. Create `src/lib/supabase/` with `admin.ts` (singleton), `browser.ts`, `server.ts`
5. Replace ALL 30+ inline `createClient(SUPABASE_SERVICE_ROLE_KEY)` calls to use `getSupabaseAdmin()`
6. Delete `lib/supabaseAdminClient.ts` after migration
7. Verify every route still works

### Sub-phase 3B: Zod Validation Schemas (Days 12-13)

1. Create `src/lib/validations/` with schemas for each domain
2. Create `src/lib/helpers/api-validation.ts` -- validation wrapper for route handlers
3. Add schemas for the 10 most critical API inputs first (booking create, checkout, pilgrim CRUD, auth)

### Sub-phase 3C: Split `database.ts` into Domain Repositories (Days 14-18)

Split 7500+ lines into ~11 files in `src/lib/repositories/`:
- `organization.repository.ts` -- organisatieService
- `organizer.repository.ts` -- organisatorService
- `user.repository.ts` -- userService
- `subscription.repository.ts` -- subscriptionPlanService + organizationSubscriptionService
- `trip.repository.ts` -- tripService
- `pilgrim.repository.ts` -- pilgrimService
- `guide.repository.ts` -- guideService
- `group.repository.ts` -- groupService
- `room.repository.ts` -- roomTypeCountsService + roomAvailabilityService + roomAssignmentService
- `booking.repository.ts` -- booking-related queries (extracted from API routes)
- `trip-settings.repository.ts` -- tripSettingsService

**Migration safety net:** Create `src/lib/repositories/index.ts` that re-exports all services under their original names. Update `database.ts` to become `export * from './repositories'`. All existing imports continue working.

Each repository:
- Imports `getSupabaseAdmin()` from `@/lib/supabase/admin` (NOT the browser client)
- Removes all `console.log` debug statements
- Returns typed data (no `any`)

### Sub-phase 3D: Split `email.ts` into Modules (Days 19-20)

Split 988 lines into `src/lib/email/`:
- `client.ts` -- Resend singleton + `logEmailToDB` helper (uses `getSupabaseAdmin()`)
- One file per email type (11 files)
- `index.ts` -- re-exports all

**Remove legacy duplicates:** Delete `sendBookingConfirmation`, `sendActivationEmail`, `sendPasswordResetEmail`, `sendInvoiceEmail`. Search for callers first; migrate any remaining to branded versions.

### Sub-phase 3E: Service Layer for Complex Routes (Days 21-23)

Create `src/lib/services/` for business logic extraction. Start with booking:
- `booking.service.ts` -- extracted from `api/booking/create/route.ts` (440 lines -> ~30-line route handler + ~100-line service)
- `payment.service.ts` -- extracted from checkout route

Route handler pattern after refactor:
```
Parse request -> Validate (Zod) -> Call service -> Return response
```

### Sub-phase 3F: Split Types + Cleanup (Days 24-25)

1. Split `lib/types.ts` (615 lines) into domain files in `src/lib/types/`
2. Clean up root directory -- move 200+ SQL files into `sql/`, analysis docs into `docs/`
3. Delete empty/unused files
4. Final import path verification

---

## PHASE 4: TESTING (Days 26-32)

**Risk: LOW | Dependencies: Phase 2 (tooling) + Phase 3 (testable architecture)**

### Problems
- No test runner configured
- Only 3 test files (all in Supabase edge functions)
- `.claude/rules/testing.md` defines Jest + Playwright but neither is set up

### Execution Order

**4.1 Set up Vitest** (chosen over Jest -- native ESM, faster, same API)
Install: `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
Create `vitest.config.ts` with `@` path alias, jsdom environment, coverage config

**4.2 Set up Playwright**
Install: `@playwright/test`. Create `playwright.config.ts`. Create `e2e/` directory.

**4.3 Test pyramid strategy**
| Layer | Tool | Coverage Target | Focus |
|-------|------|----------------|-------|
| Unit (60%) | Vitest | 80% for critical paths | Validations, helpers, services |
| Integration (30%) | Vitest | 50% | API route handlers + service layer |
| E2E (10%) | Playwright | Critical journeys | Booking flow, admin login |

**4.4 Write initial unit tests** (priority order)
1. Validation schemas (`lib/validations/__tests__/`)
2. API error helper (`lib/helpers/__tests__/api-error.test.ts`)
3. Rate limiter (`lib/helpers/__tests__/rate-limit.test.ts`)
4. Booking service (`lib/services/__tests__/booking.service.test.ts`)
5. Email dispatch (`lib/email/__tests__/`)

**4.5 Write initial E2E tests**
1. Public booking flow (`e2e/booking.spec.ts`)
2. Admin login + dashboard (`e2e/admin-dashboard.spec.ts`)

---

## PHASE 5: CI/CD & BRANCHING (Days 33-36, Design + Implementation)

**Risk: LOW-MEDIUM | Dependencies: Phase 2 + 4**

### Branch Model

```
feature/* --> dev --> main
hotfix/*  --> main (cherry-pick back to dev)
```

- **`main`** -- production, protected: require PR + 1 approval + all checks pass, no force push
- **`dev`** -- integration/staging, protected: require PR + all checks pass
- **`feature/*`** -- feature branches, PR into `dev`
- **`hotfix/*`** -- emergency fixes, PR directly into `main`

### CI Pipeline (`.github/workflows/ci.yml`)

```
+-----------+   +--------------+
|   Lint    |   |  Type-check  |    (parallel, fast)
+-----+-----+   +------+-------+
      +--------+--------+
               v
          +--------+
          |  Test  |              (needs lint + type-check)
          +----+---+
               v
          +--------+
          | Build  |              (needs tests)
          +--------+

+--------------+
|   Gitleaks   |                  (parallel, independent)
+--------------+
```

Triggers: PR to `dev` or `main`, push to `dev` or `main`.

### Environment Strategy

| Environment | Branch | Deployment | Purpose |
|-------------|--------|------------|---------|
| Development | local | `pnpm dev` | Local development |
| Staging | `dev` | Auto-deploy on push (after CI passes) | QA, integration testing |
| Production | `main` | Auto-deploy on push (gated by PR approval + CI) | Live users |

### Deployment Decision: Auto-deploy staging, PR-gated production

**Why NOT tagged releases at this stage:**
- Small team (1-3 developers) -- tagging adds ceremony without proportional benefit
- PR approval on `main` already provides the human review gate
- Can upgrade to tag-based releases later if team grows

**Platform:** Vercel (inferred from `.vercel` in `.gitignore`):
- Production domain on `main`
- Preview deployments on PRs
- Staging domain on `dev`

---

## Phase Dependency Graph

```
Phase 1 (Security)        <-- MUST be first, live vulnerabilities
    |
    v
Phase 2 (Tooling)         <-- Foundation for all subsequent work
    |
    v
Phase 3 (Architecture)    <-- Largest phase, split into 6 sub-phases
    |
    v
Phase 4 (Testing)         <-- Needs testable architecture from Phase 3
    |
    v
Phase 5 (CI/CD)           <-- Needs tests + tooling scripts to put in pipeline
```

---

## Risk Register

| Risk | Probability | Impact | Mitigation |
|------|-------------|--------|------------|
| Breaking booking flow during Phase 3 | HIGH | CRITICAL | Manual smoke test after each sub-phase; commit frequently |
| `src/` migration breaks all imports | MEDIUM | HIGH | Update tsconfig path alias first; use find-and-replace for `@/` imports |
| Supabase client swap causes auth issues | MEDIUM | HIGH | Test each route individually; keep old files as fallback until verified |
| ESLint auto-fix changes logic | LOW | MEDIUM | Review all auto-fix diffs carefully |
| `database.ts` split causes import errors | MEDIUM | MEDIUM | Re-export index.ts for backwards compatibility |
| Rate limiting blocks legitimate users | MEDIUM | MEDIUM | Start generous (60 req/min); monitor before tightening |

---

## Verification Plan

After each phase, verify:
1. **`pnpm build`** succeeds without errors
2. **Manual smoke test:** Login -> Dashboard -> Create booking -> Payment flow
3. **`pnpm type-check`** passes (Phase 2+)
4. **`pnpm lint`** passes (Phase 2+)
5. **`pnpm test`** passes (Phase 4+)
6. **Gitleaks scan** clean (Phase 1+)
