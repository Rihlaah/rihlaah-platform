# Rihlaah-Web: Production-Grade Refactor Plan

## Context

**Why this change is needed:** The rihlaah-web application is a working MVP for a pilgrimage booking platform (Next.js 15, Supabase, Stripe, Resend) built by a developer with limited experience. While functional, it has critical security vulnerabilities (hardcoded secret fallbacks, error detail leakage), a 264KB god file (`lib/database.ts`), zero test infrastructure, no linting, no CI/CD pipeline, and architectural patterns that won't survive production scale. The project's own `.claude/rules/clean-code.md` rules are not being followed.

**Intended outcome:** A secure, maintainable, testable, production-grade codebase with enforced quality gates, proper separation of concerns, a full OTAP deployment street, and a CI/CD pipeline — all without breaking the existing working functionality.

**Phase ordering rationale:** The architecture refactor (old Phase 3) has been moved to Phase 5 because it carries the highest risk and impact. By establishing testing infrastructure (Phase 3) and a full OTAP deployment pipeline (Phase 4) first, the architecture refactor happens with safety nets in place: CI catches regressions, OTAP enables controlled rollout, and test scaffolding validates each sub-phase. A final hardening phase (Phase 6) provides full coverage after the dust settles.

**Current status:** Phases 1, 1b, 2, 3, and 4 are complete. Next: Phase 5 (Architecture Refactor).

---

## Phase Overview

```
Phase 1  (Security)          ✅ DONE — Hardcoded secrets, error leakage, headers, rate limiting, Gitleaks.
    │
    v
Phase 1b (Security in CI)    ✅ DONE — TruffleHog, Semgrep, pnpm audit, SonarCloud, OWASP ZAP, Vercel bypass.
    │
    v
Phase 2  (Tooling & DX)      ✅ DONE — ESLint, Prettier, Husky, commitlint, import sorting, scripts.
    │
    v
Phase 3  (Test Infra Setup)  ✅ DONE — Vitest, Playwright, k6, LHCI, CI test pipeline. Scaffolding only.
    │
    v
Phase 4  (Infra & OTAP)      ✅ DONE — OTAP street, CI/CD workflows, branch model, Vercel + Supabase setup.
    │
    v
Phase 5  (Architecture)      ← NEXT. src/ migration, god file split, service layer, repository pattern.
    │                           Protected by CI, OTAP, and test scaffolding from previous phases.
    v
Phase 6  (Test & Hardening)  ← Full coverage. Regression. Performance. Security. Production sign-off.
```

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
├── perf/                             # k6 performance test scripts
├── public/                           # Static assets (stays at root)
├── docs/                             # Analysis, planning, documentation
├── sql/                              # SQL scripts (moved from root)
│   ├── migrations/
│   ├── debug/
│   └── fixes/
│
├── .github/workflows/                # CI/CD + existing cron workflows
│   ├── ci-pr-checks.yml             # Lint, type-check, build, test, gitleaks on PRs
│   ├── deploy-test.yml              # Supabase deploy on push to develop
│   ├── deploy-acceptance.yml        # Supabase deploy on push to main
│   ├── deploy-production.yml        # Tag-triggered production deploy
│   ├── cron-check-abandoned-bookings.yml  # Existing
│   ├── daily-system-checks.yml            # Existing
│   ├── trigger-reminders.yml              # Existing
│   └── update-pilgrim-status-cronjob.yml  # Existing
│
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
├── k6.config.js                     # k6 performance test config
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
- `e2e/` = Playwright E2E tests at root level (Playwright convention)
- `perf/` = k6 performance test scripts at root level

---

## PHASE 1: SECURITY FIXES

**Status: DONE**
**Risk: HIGH | Dependencies: None | Must be done first**

### Problems

| ID  | Severity | Issue                                                                                                  | Location             |
| --- | -------- | ------------------------------------------------------------------------------------------------------ | -------------------- |
| S1  | CRITICAL | Hardcoded admin secret fallback `'internal-secret-key-change-in-production'`                           | 11 files (see below) |
| S2  | HIGH     | Error details (`error.message`, `rpcError.details`, `error.stack`) returned to client in 500 responses | 30+ API routes       |
| S3  | HIGH     | No security headers (CSP, HSTS, X-Frame-Options)                                                       | `next.config.ts`     |
| S4  | MEDIUM   | Debug/test pages accessible in production                                                              | 4 files              |
| S5  | MEDIUM   | No rate limiting on any API routes                                                                     | All 64 routes        |
| S6  | MEDIUM   | 25MB server action body size limit (abuse vector)                                                      | `next.config.ts`     |
| S7  | LOW      | No `.env.example` documenting required variables                                                       | Missing file         |
| S8  | LOW      | 1000+ debug console.log statements logging sensitive data                                              | Throughout           |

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

**Implementation:** For each file, replace:

```typescript
// BEFORE (vulnerable)
const adminSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production';

// AFTER (safe)
const adminSecret = process.env.ADMIN_SECRET;
if (!adminSecret) throw new Error('ADMIN_SECRET environment variable is required');
```

**1.2 Create centralized API error helper**
New file: `lib/api-error.ts`

```typescript
// Purpose: Safe error responses that never leak internals
// Usage: return apiError('Failed to create booking', error, 500)
//
// In development: returns error.message for debugging
// In production: returns generic message only
//
// Must be used in ALL catch blocks in API routes instead of:
//   return NextResponse.json({ error: error.message }, { status: 500 })
```

Then replace error detail exposure in all API routes. Start with highest-traffic: `booking/create`, `booking/checkout`, `admin/finance`.

**1.3 Add security headers**
Modify `next.config.ts` — add `headers()` with:

- `Content-Security-Policy` (must allow Stripe JS, Supabase, and inline styles for Tailwind)
- `Strict-Transport-Security` (HSTS)
- `X-Frame-Options: DENY`
- `X-Content-Type-Options: nosniff`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy` (disable camera, microphone, geolocation)

**1.4 Remove debug/test pages (S4)**
Delete these files entirely:

- `app/debug-user/` (full directory)
- `app/test-amadeus-schedule/` (full directory)
- `app/api/test-documents/` (full directory)
- `app/api/test-email/` (full directory)

**1.5 Reduce body size limit (S6)**
In `next.config.ts`, change `serverActions.bodySizeLimit` from `'25mb'` to `'4mb'`.

**1.6 Add rate limiting (S5)**
Create `lib/rate-limit.ts` using in-memory Map with sliding window. Apply to:

- `/api/auth/*` routes (10 req/min)
- `/api/booking/create` (30 req/min)
- `/api/booking/checkout` (20 req/min)
- All public routes (60 req/min default)

**Implementation pattern for each route:**

```typescript
import { rateLimit } from '@/lib/rate-limit';
const limiter = rateLimit({ interval: 60_000, uniqueTokenPerInterval: 500 });

export async function POST(req: Request) {
  try {
    await limiter.check(10, getClientIp(req));
  } catch {
    return NextResponse.json({ error: 'Rate limit exceeded' }, { status: 429 });
  }
  // ... existing handler
}
```

**1.7 Create `.env.example` (S7)**
Document all required environment variables with descriptions:

```
NEXT_PUBLIC_SUPABASE_URL=         # Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=    # Supabase anonymous key (public)
SUPABASE_SERVICE_ROLE_KEY=        # Supabase service role key (server-side only)
STRIPE_SECRET_KEY=                # Stripe API secret key
STRIPE_WEBHOOK_SECRET=            # Stripe webhook signing secret
RESEND_API_KEY=                   # Resend email API key
NEXT_PUBLIC_SITE_URL=             # Full site URL (e.g., https://app.rihlaah.nl)
NEXT_PUBLIC_APP_URL=              # App URL (same as SITE_URL in most cases)
ADMIN_SECRET=                     # Secret for internal API auth
CRON_SECRET=                      # Secret for cron job auth
NEXT_APP_CRON_SECRET=             # Secret for Next.js cron endpoints
AMADEUS_API_KEY=                  # Amadeus flight API key
AMADEUS_API_SECRET=               # Amadeus flight API secret
```

**1.8 Set up Gitleaks**

- Add `.gitleaks.toml` config (allow known test values, `.env.example`)
- Add `.github/workflows/gitleaks.yml` GitHub Actions workflow
- Run one-time history scan: `gitleaks detect --source . --verbose`

### Verification Checklist (Phase 1)

- [ ] `pnpm build` succeeds
- [ ] No hardcoded secrets in codebase (`grep -r 'internal-secret-key' .` returns nothing)
- [ ] All API error responses return generic messages in production mode
- [ ] Security headers present (check with `curl -I https://app.rihlaah.nl`)
- [ ] Debug pages return 404
- [ ] Rate limiting returns 429 on excessive requests
- [ ] `.env.example` documents all required variables
- [ ] Gitleaks scan passes

---

## PHASE 1b: SECURITY & CODE QUALITY IN CI/CD

**Status: DONE**
**Risk: LOW | Dependencies: Phase 1 + Phase 4 (CI workflows exist)**

TruffleHog, Semgrep (OWASP Top 10), pnpm audit, SonarCloud, OWASP ZAP DAST, and Playwright Vercel bypass header. See [phase-1b-security-in-pipeline.md](./phase-1b-security-in-pipeline.md) for full detail.

---

## PHASE 2: TOOLING & DEVELOPER EXPERIENCE

**Status: DONE**
**Risk: LOW | Dependencies: Phase 1 complete**

### Problems

- No ESLint configuration at all
- No Prettier config file (only in devDependencies)
- No `lint`, `format`, `type-check`, or `test` scripts in `package.json`
- No Husky/lint-staged for pre-commit hooks
- Two date libraries (`date-fns` AND `dayjs`) for same purpose

### Execution Order

**2.1 ESLint setup**

Install dependencies:

```bash
pnpm add -D eslint @typescript-eslint/parser @typescript-eslint/eslint-plugin eslint-config-next eslint-plugin-react eslint-plugin-react-hooks
```

Create `eslint.config.mjs` with flat config format. Rules aligned to `.claude/rules/clean-code.md`:

```javascript
// Key rules (warn first to avoid blocking existing code):
// max-lines-per-function: ["warn", { max: 50 }]
// max-params: ["warn", 3]
// no-console: ["warn", { allow: ["error"] }]
// @typescript-eslint/no-explicit-any: "warn"
// complexity: ["warn", 10]
```

**2.2 Prettier setup**

Install: `pnpm add -D prettier-plugin-tailwindcss`

Create `.prettierrc`:

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "all",
  "printWidth": 100,
  "plugins": ["prettier-plugin-tailwindcss"]
}
```

Create `.prettierignore`: `node_modules`, `.next`, `public`, `supabase/.temp`, `*.generated.*`

**2.3 Package.json scripts**

Add all missing scripts to `package.json`:

```json
{
  "scripts": {
    "dev": "next dev --turbopack",
    "build": "next build --turbopack",
    "start": "next start",
    "lint": "eslint . --max-warnings 0",
    "lint:fix": "eslint . --fix",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "type-check": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "test:e2e": "playwright test",
    "test:perf": "k6 run perf/login-load.js",
    "validate": "pnpm lint && pnpm type-check && pnpm test && pnpm build"
  }
}
```

**2.4 Husky + lint-staged**

Install: `pnpm add -D husky lint-staged`

Setup:

```bash
pnpm exec husky init
```

`.husky/pre-commit`:

```bash
pnpm exec lint-staged
```

`package.json` lint-staged config:

```json
{
  "lint-staged": {
    "*.{ts,tsx}": ["eslint --fix", "prettier --write"],
    "*.{json,md,css}": ["prettier --write"]
  }
}
```

**2.5 Consolidate date library**

Keep `dayjs` (used in 3 files, lighter weight, better tree-shaking).
Replace `date-fns` usage in `app/dashboard/organisator/page.tsx`.
Remove: `pnpm remove date-fns`

**How to find and replace:** Search for `import.*from ['"]date-fns` in the codebase. Each usage should be converted to the dayjs equivalent:

- `format(date, 'yyyy-MM-dd')` → `dayjs(date).format('YYYY-MM-DD')`
- `isAfter(a, b)` → `dayjs(a).isAfter(b)`
- `differenceInDays(a, b)` → `dayjs(a).diff(b, 'day')`

**2.6 Initial format pass**

Run `pnpm format` once to establish baseline. Commit as a standalone formatting commit with message: `style: apply Prettier formatting to entire codebase`. This must be a separate commit to keep `git blame` useful.

### Verification Checklist (Phase 2)

- [ ] `pnpm lint` runs without errors
- [ ] `pnpm format:check` passes
- [ ] `pnpm type-check` passes
- [ ] `pnpm build` succeeds
- [ ] Pre-commit hook blocks commits with lint errors
- [ ] No `date-fns` imports remain
- [ ] `package.json` has all required scripts

---

## PHASE 3: TESTING INFRASTRUCTURE SETUP (Foundation Only)

**Status: DONE**
**Risk: LOW | Dependencies: Phase 2 complete (needs lint/format scripts)**

**IMPORTANT: This phase sets up testing SCAFFOLDING and CI integration only. Do NOT write comprehensive test suites here. The goal is:**

- CI pipeline readiness (tests run in GitHub Actions)
- Tooling validation (frameworks work correctly)
- Environment validation (test runners can access the app)
- Deployment safety foundation (basic smoke tests catch catastrophic failures)

### Execution Order

**3.1 Vitest setup + basic unit test**

Install dependencies:

```bash
pnpm add -D vitest @vitejs/plugin-react @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom
```

Create `vitest.config.ts`:

```typescript
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/lib/**', 'src/components/**'],
      exclude: ['src/**/*.test.*', 'src/test-setup.ts'],
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
```

Create `src/test-setup.ts`:

```typescript
import '@testing-library/jest-dom/vitest';
```

Create ONE basic unit test to validate the setup — `src/lib/helpers/__tests__/sanity.test.ts`:

```typescript
import { describe, it, expect } from 'vitest';

describe('Test infrastructure', () => {
  it('should run a basic test', () => {
    expect(1 + 1).toBe(2);
  });
});
```

Verify: `pnpm test` passes with 1 test.

**3.2 Integration test scaffolding**

Create ONE basic integration test that validates API route handler testing works — `src/app/api/__tests__/health.test.ts`:

First, create a health check endpoint — `src/app/api/health/route.ts`:

```typescript
import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({ status: 'ok', timestamp: new Date().toISOString() });
}
```

Then the test:

```typescript
import { describe, it, expect } from 'vitest';
import { GET } from '../health/route';

describe('GET /api/health', () => {
  it('should return status ok', async () => {
    const response = await GET();
    const data = await response.json();
    expect(response.status).toBe(200);
    expect(data.status).toBe('ok');
  });
});
```

**3.3 Smoke test setup**

Create `src/__tests__/smoke.test.ts` — basic tests that verify critical pages render:

```typescript
import { describe, it, expect } from 'vitest';

describe('Smoke tests', () => {
  it('should have required environment variables defined', () => {
    // Validates that env loading works in test environment
    // In CI, these will be dummy values — we just check the mechanism works
    expect(typeof process.env.NODE_ENV).toBe('string');
  });
});
```

The real smoke tests (HTTP-level) will be in the CI workflow hitting deployed URLs (see Phase 4 deploy workflows).

**3.4 Playwright setup + login page E2E test**

Install:

```bash
pnpm add -D @playwright/test
pnpm exec playwright install --with-deps chromium
```

Create `playwright.config.ts`:

```typescript
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'html',
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: process.env.CI
    ? undefined
    : {
        command: 'pnpm dev',
        url: 'http://localhost:3000',
        reuseExistingServer: true,
      },
});
```

Create ONE E2E test — `e2e/login.spec.ts`:

```typescript
import { test, expect } from '@playwright/test';

test.describe('Login page', () => {
  test('should load the login page', async ({ page }) => {
    await page.goto('/login');
    await expect(page).toHaveTitle(/Rihlaah/i);
    // Verify the login form is visible
    await expect(page.getByRole('button', { name: /inloggen|login/i })).toBeVisible();
  });

  test('should show validation errors on empty submit', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: /inloggen|login/i }).click();
    // Should show some form of error (exact text depends on implementation)
    await expect(page.locator('[role="alert"], .error, [data-error]')).toBeVisible();
  });
});
```

Verify: `pnpm test:e2e` passes with 2 tests.

**3.5 k6 performance test setup + login page load test**

Install k6 (system-level, not npm):

```bash
# On CI (Ubuntu): sudo apt-get install k6
# On macOS: brew install k6
# On Arch Linux: pacman -S k6
```

Create `perf/login-load.js`:

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

// Configuration: 100-200 concurrent virtual users loading the login page
export const options = {
  stages: [
    { duration: '30s', target: 100 }, // Ramp up to 100 users
    { duration: '1m', target: 200 }, // Ramp up to 200 users
    { duration: '30s', target: 200 }, // Hold at 200 users
    { duration: '30s', target: 0 }, // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests under 2s
    http_req_failed: ['rate<0.05'], // Less than 5% failure rate
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3000';

export default function () {
  // Load the login page
  const loginPage = http.get(`${BASE_URL}/login`);
  check(loginPage, {
    'login page returns 200': (r) => r.status === 200,
    'login page loads within 2s': (r) => r.timings.duration < 2000,
    'login page contains form': (r) => r.body.includes('login') || r.body.includes('inloggen'),
  });

  // Load the health endpoint
  const health = http.get(`${BASE_URL}/api/health`);
  check(health, {
    'health check returns 200': (r) => r.status === 200,
  });

  sleep(1); // Think time between requests
}
```

Run locally to validate: `k6 run --vus 10 --duration 10s perf/login-load.js` (reduced load for local test).

**3.6 CI integration**

Add test jobs to the PR checks workflow (created in Phase 4, but the scripts are ready):

- `pnpm test` — runs Vitest unit + integration tests
- `pnpm test:e2e` — runs Playwright E2E tests (against preview deployment URL)
- `pnpm test:perf` — runs k6 load test (against preview deployment URL, optional/manual)

The actual `.github/workflows/ci-pr-checks.yml` file is created in Phase 4.

### Verification Checklist (Phase 3)

- [ ] `pnpm test` passes (3 unit/integration tests)
- [ ] `pnpm test:e2e` passes (2 E2E tests against local dev server)
- [ ] `k6 run --vus 10 --duration 10s perf/login-load.js` completes without errors
- [ ] All test configs resolve `@/` path alias correctly
- [ ] Coverage report generates in `coverage/` directory

---

## PHASE 4: INFRASTRUCTURE & OTAP

**Status: DONE**
**Risk: MEDIUM | Dependencies: Phase 2 (scripts) + Phase 3 (test commands)**

This phase establishes the full deployment pipeline and OTAP (Ontwikkeling, Test, Acceptatie, Productie) street. After this phase, every code change flows through controlled environments before reaching production.

### 4.1 Platform Decision: Vercel

**Recommendation: Vercel. This is not a close call for this project.**

| Criteria                                | Vercel                                                  | Cloudflare Pages                     |
| --------------------------------------- | ------------------------------------------------------- | ------------------------------------ |
| Next.js 15 App Router                   | Native first-party support                              | Via `@opennextjs/cloudflare` adapter |
| Server Actions (`bodySizeLimit: '4mb'`) | Full support                                            | Needs workarounds for large payloads |
| Middleware (Supabase SSR cookies)       | Native Edge Runtime                                     | Works but not primary test target    |
| Turbopack builds                        | Native                                                  | Not applicable                       |
| Preview deployments per PR              | Automatic, zero-config                                  | Supported, requires adapter setup    |
| Per-branch env var scoping              | Native (Production/Preview/Development + branch filter) | Production/Preview only              |
| Cost (1-3 devs, Pro plan)               | ~$20-60/month                                           | ~$5/month                            |

**Why Vercel:**

1. **Already in use** — `.vercel` is in `.gitignore`, project is already deployed on Vercel.
2. **Native compatibility** — The middleware at `middleware.ts` creates a Supabase server client, calls `getUser()`, runs an RPC `is_user_active`, and manages cookie state. This works on Vercel Edge Runtime with zero configuration.
3. **64 API routes + 20 edge function callbacks** — All work natively. Migrating to Cloudflare means testing every single route with the OpenNext adapter.
4. **Cost is irrelevant at this scale** — The $15-55/month cost difference does not justify weeks of migration and debugging work for a 1-3 person team.
5. **Revisit threshold** — Only reconsider if Vercel costs exceed ~$500/month, which implies significant revenue.

### 4.2 Deployment Strategy: Hybrid (Branch + Tag)

**Recommendation: Branch-based for Development/Test/Acceptance. Tag-based for Production.**

#### Why not pure branch-based:

- No immutable release artifacts — "what's in production?" requires checking commit history
- Rollback means reverting commits or force-pushing (destructive)
- No audit trail of "version X was deployed at time Y"
- Production deploys happen on every merge to `main` — no explicit release gate

#### Why not pure tag-based:

- Too much ceremony for daily development in a 1-3 person team
- Lower environments (Test, Acceptance) need speed, not release discipline
- Does not map naturally to Vercel's branch-based deployment model

#### The hybrid approach gives you both:

- **Speed** where it matters: merge a PR to `develop` → Test deploys automatically. No tagging ceremony.
- **Control** where it matters: Production only deploys when you explicitly create a semver tag on `main`.
- **Audit trail**: `git tag -l` shows every production release. `git log v1.1.0..v1.2.0` shows exactly what changed.
- **Trivial rollback**: To roll back production, run `vercel promote <previous-deployment>` or redeploy the previous tag. No commit reverting.
- **Same artifact promotion**: Vercel `promote` reuses the exact build artifact that was tested in Acceptance. No rebuild at production time.

#### Tag convention: Semantic versioning `v{major}.{minor}.{patch}`

- `v1.0.0` — initial production release after refactor
- `v1.1.0` — new features
- `v1.1.1` — patches and hotfixes
- `v2.0.0` — breaking changes (e.g., Rihlaah 2.0 marketplace pivot)

### 4.3 Branch Model

```
feature/* ──PR──→ develop ──auto──→ Test (test.rihlaah.nl)
                     │
                     └──PR──→ main ──auto──→ Acceptance (staging.rihlaah.nl)
                                 │
                                 └──tag v*.*.*──→ Production (app.rihlaah.nl)

hotfix/*  ──PR──→ main ──auto──→ Acceptance ──tag──→ Production
                                 │
                                 └── cherry-pick back to develop
```

**Branch purposes:**

- **`main`** — Production-ready code. Every commit has passed CI and review.
- **`develop`** — Integration branch. Where feature branches merge and are tested together.
- **`feature/*`** — Feature branches. Short-lived, PR into `develop`.
- **`hotfix/*`** — Emergency fixes. Branch from `main`, PR directly into `main`, cherry-pick to `develop`.

### 4.4 OTAP Street Implementation

**4.4.1 Domain setup (Vercel)**

| Environment | Domain               | Vercel Config                                   |
| ----------- | -------------------- | ----------------------------------------------- |
| Development | `localhost:3000`     | N/A (local)                                     |
| Test        | `test.rihlaah.nl`    | Branch alias → `develop`                        |
| Acceptance  | `staging.rihlaah.nl` | Branch alias → `main` (preview, not production) |
| Production  | `app.rihlaah.nl`     | Production deployment (tag-triggered)           |

Configure in Vercel Dashboard:

1. Add `app.rihlaah.nl` as production domain
2. Add `staging.rihlaah.nl` as preview domain, assign to `main` branch
3. Add `test.rihlaah.nl` as preview domain, assign to `develop` branch

**4.4.2 Environment variable matrix (Vercel)**

| Variable                        | Dev (local `.env.local`) | Test (Preview, branch: develop) | Acceptance (Preview, branch: main) | Production               |
| ------------------------------- | ------------------------ | ------------------------------- | ---------------------------------- | ------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`      | `http://127.0.0.1:54321` | Non-prod Supabase URL           | Non-prod Supabase URL              | Prod Supabase URL        |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Local anon key           | Non-prod anon key               | Non-prod anon key                  | Prod anon key            |
| `SUPABASE_SERVICE_ROLE_KEY`     | Local service role key   | Non-prod service role key       | Non-prod service role key          | Prod service role key    |
| `STRIPE_SECRET_KEY`             | `sk_test_...`            | `sk_test_...`                   | `sk_test_...`                      | **`sk_live_...`**        |
| `STRIPE_WEBHOOK_SECRET`         | Stripe CLI `whsec_...`   | Test `whsec_...`                | Acceptance `whsec_...`             | Prod `whsec_...`         |
| `RESEND_API_KEY`                | Test key                 | Test key                        | Test key                           | Prod key                 |
| `NEXT_PUBLIC_SITE_URL`          | `http://localhost:3000`  | `https://test.rihlaah.nl`       | `https://staging.rihlaah.nl`       | `https://app.rihlaah.nl` |
| `ADMIN_SECRET`                  | Dev secret               | **Unique**                      | **Unique**                         | **Unique**               |
| `CRON_SECRET`                   | Dev secret               | **Unique**                      | **Unique**                         | **Unique**               |
| `NEXT_APP_CRON_SECRET`          | Dev secret               | **Unique**                      | **Unique**                         | **Unique**               |

**Critical rule:** NEVER share `ADMIN_SECRET`, `CRON_SECRET`, or `SUPABASE_SERVICE_ROLE_KEY` between Production and any other environment. Generate unique values per environment.

**How to configure in Vercel:**

- Set Production variables scoped to "Production" only
- Set Test variables scoped to "Preview" with Git Branch filter `develop`
- Set Acceptance variables scoped to "Preview" with Git Branch filter `main`

**4.4.3 Supabase project setup**

| Supabase Project          | Used By           | Purpose                                                           |
| ------------------------- | ----------------- | ----------------------------------------------------------------- |
| Local (`supabase start`)  | Development       | Free. Local DB, auth, storage. Already configured.                |
| `rihlaah-nonprod` (cloud) | Test + Acceptance | Shared non-production cloud project. Test data. Stripe test mode. |
| `rihlaah-prod` (cloud)    | Production        | Real users. Real data. Stripe live mode.                          |

**Why 2 cloud projects, not 3:**

- Supabase Free Tier allows 2 active projects. Pro Plan ($25/mo) for more.
- Maintaining schema migrations, edge function deployments, secrets, and RLS policies across 3+ cloud projects is excessive overhead for 1-3 devs.
- Test and Acceptance share a Supabase project — acceptable because Acceptance is a short-lived verification gate, not a long-running environment.
- Split to 3 cloud projects later if team grows or compliance requires full isolation.

**Migration strategy:**

- All migration files in `supabase/migrations/` must be applied in order to each project.
- CI runs `supabase db push --project-ref <ref>` during deploy workflows.
- Production migrations require the `environment: production` GitHub Actions gate (manual approval).

**Edge function deployment:**

- CI runs `supabase functions deploy --project-ref <ref>` for all 20 functions.
- The `_shared/` directory deploys automatically as part of function deployment.

**4.4.4 Stripe per-environment config**

| Environment | Stripe Mode           | Webhook Endpoint                                       |
| ----------- | --------------------- | ------------------------------------------------------ |
| Development | Test (`sk_test_`)     | Stripe CLI → `localhost:3000`                          |
| Test        | Test (`sk_test_`)     | Supabase non-prod Edge Function → `test.rihlaah.nl`    |
| Acceptance  | Test (`sk_test_`)     | Supabase non-prod Edge Function → `staging.rihlaah.nl` |
| Production  | **Live** (`sk_live_`) | Supabase prod Edge Function → `app.rihlaah.nl`         |

Configure Stripe Dashboard:

- Test mode webhook: endpoint = `https://<nonprod-ref>.supabase.co/functions/v1/webhook-stripe`
- Live mode webhook: endpoint = `https://<prod-ref>.supabase.co/functions/v1/webhook-stripe`

### 4.5 GitHub Actions Workflows

**4.5.1 PR Checks — `.github/workflows/ci-pr-checks.yml`**

Triggers: Pull request to `develop` or `main`.

```yaml
name: PR Checks
on:
  pull_request:
    branches: [develop, main]

jobs:
  lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'pnpm' }
      - run: pnpm install --frozen-lockfile
      - run: pnpm lint

  type-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'pnpm' }
      - run: pnpm install --frozen-lockfile
      - run: pnpm type-check

  test:
    needs: [lint, type-check]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'pnpm' }
      - run: pnpm install --frozen-lockfile
      - run: pnpm test

  build:
    needs: [lint, type-check]
    runs-on: ubuntu-latest
    env:
      # Dummy values for build-time validation (not real secrets)
      NEXT_PUBLIC_SUPABASE_URL: 'https://placeholder.supabase.co'
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'placeholder'
      NEXT_PUBLIC_SITE_URL: 'https://placeholder.vercel.app'
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - uses: actions/setup-node@v4
        with: { node-version: 20, cache: 'pnpm' }
      - run: pnpm install --frozen-lockfile
      - run: pnpm build

  security:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - uses: gitleaks/gitleaks-action@v2
        env:
          GITLEAKS_LICENSE: ${{ secrets.GITLEAKS_LICENSE }}
```

**Pipeline diagram:**

```
┌──────────┐   ┌──────────────┐
│   Lint   │   │  Type-check  │   ← parallel, fast (~30s each)
└────┬─────┘   └──────┬───────┘
     └────────┬────────┘
              v
       ┌──────┴──────┐
  ┌────┤             ├────┐
  v    └─────────────┘    v
┌──────┐            ┌─────────┐
│ Test │            │  Build  │   ← parallel, need lint+type-check
└──────┘            └─────────┘

┌────────────┐
│  Security  │                    ← fully independent
└────────────┘
```

**4.5.2 Deploy to Test — `.github/workflows/deploy-test.yml`**

Triggers: Push to `develop` (after PR merge).

```yaml
name: Deploy to Test
on:
  push:
    branches: [develop]

jobs:
  deploy-supabase:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
      - run: supabase db push --project-ref ${{ secrets.SUPABASE_NONPROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      - run: supabase functions deploy --project-ref ${{ secrets.SUPABASE_NONPROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}

  smoke-test:
    needs: deploy-supabase
    runs-on: ubuntu-latest
    steps:
      - run: sleep 60 # Wait for Vercel deployment
      - run: curl -f https://test.rihlaah.nl/api/health || exit 1
      - run: curl -sf https://test.rihlaah.nl/login | grep -q 'login\|inloggen' || exit 1
```

Note: Vercel auto-deploys the `develop` branch. This workflow only handles Supabase-side deployment + smoke test.

**4.5.3 Deploy to Acceptance — `.github/workflows/deploy-acceptance.yml`**

Triggers: Push to `main` (after PR merge from `develop`).

```yaml
name: Deploy to Acceptance
on:
  push:
    branches: [main]
    tags-ignore: ['*'] # Don't run on tag pushes (handled by production workflow)

jobs:
  deploy-supabase:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
      - run: supabase db push --project-ref ${{ secrets.SUPABASE_NONPROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      - run: supabase functions deploy --project-ref ${{ secrets.SUPABASE_NONPROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}

  smoke-test:
    needs: deploy-supabase
    runs-on: ubuntu-latest
    steps:
      - run: sleep 60
      - run: curl -f https://staging.rihlaah.nl/api/health || exit 1
      - run: curl -sf https://staging.rihlaah.nl/login | grep -q 'login\|inloggen' || exit 1
```

**4.5.4 Deploy to Production — `.github/workflows/deploy-production.yml`**

Triggers: Push of tag matching `v*`.

```yaml
name: Deploy to Production
on:
  push:
    tags: ['v*']

jobs:
  validate-tag:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - name: Verify tag is on main
        run: |
          TAG_COMMIT=$(git rev-list -n 1 ${{ github.ref }})
          MAIN_COMMITS=$(git rev-list origin/main)
          if ! echo "$MAIN_COMMITS" | grep -q "$TAG_COMMIT"; then
            echo "ERROR: Tag must be on the main branch"
            exit 1
          fi
      - name: Verify semver format
        run: |
          TAG="${{ github.ref_name }}"
          if [[ ! "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
            echo "ERROR: Tag must follow semver format (v1.2.3)"
            exit 1
          fi

  deploy-supabase-prod:
    needs: validate-tag
    runs-on: ubuntu-latest
    environment: production # Requires manual approval in GitHub
    steps:
      - uses: actions/checkout@v4
      - uses: supabase/setup-cli@v1
      - run: supabase db push --project-ref ${{ secrets.SUPABASE_PROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}
      - run: supabase functions deploy --project-ref ${{ secrets.SUPABASE_PROD_REF }}
        env:
          SUPABASE_ACCESS_TOKEN: ${{ secrets.SUPABASE_ACCESS_TOKEN }}

  promote-vercel:
    needs: validate-tag
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
      - run: npm i -g vercel
      - run: vercel deploy --prod --token=${{ secrets.VERCEL_TOKEN }}
        env:
          VERCEL_ORG_ID: ${{ secrets.VERCEL_ORG_ID }}
          VERCEL_PROJECT_ID: ${{ secrets.VERCEL_PROJECT_ID }}

  post-deploy:
    needs: [deploy-supabase-prod, promote-vercel]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Create GitHub Release
        run: gh release create ${{ github.ref_name }} --generate-notes
        env:
          GH_TOKEN: ${{ github.token }}
      - name: Smoke test production
        run: |
          sleep 60
          curl -f https://app.rihlaah.nl/api/health || exit 1
          curl -sf https://app.rihlaah.nl/login | grep -q 'login\|inloggen' || exit 1
```

**Key design element: `environment: production`** — This GitHub Environments feature enables:

- Required reviewers (even for solo dev — acts as "are you sure?" gate)
- Environment-scoped secrets (production Supabase keys, Stripe live keys)
- Deployment protection rules
- Audit trail of every production deployment

**4.5.5 Existing cron workflows — no changes**

The 4 existing cron workflows must ONLY run against production:

- `cron-check-abandoned-bookings.yml` — Every 10 min, Supabase Edge Function
- `daily-system-checks.yml` — Daily 02:00 UTC, Next.js API endpoint
- `trigger-reminders.yml` — Daily 09:00 UTC, Supabase Edge Functions
- `update-pilgrim-status-cronjob.yml` — Daily 23:01 UTC, Supabase Edge Function

These reference GitHub Secrets that must contain production values. Do NOT parameterize them for multiple environments — they process real user data and send real emails.

### 4.6 Branch Protection Rules

**`main` branch:**

- Require pull request before merging
- Require at least 1 approval (establish the habit even for solo dev)
- Require status checks to pass: `lint`, `type-check`, `build`, `test`, `security`
- Require branches to be up to date before merging
- No force push
- No deletion
- Require linear history (squash merge recommended)

**`develop` branch:**

- Require pull request before merging (no direct push)
- Require status checks to pass: `lint`, `type-check`, `build`
- Allow squash merge
- No force push

**`feature/*`, `hotfix/*` branches:**

- No restrictions (developer autonomy)
- Auto-delete after PR merge (GitHub setting)

### 4.7 Required GitHub Secrets

| Secret                      | Where Used                     | Description                           |
| --------------------------- | ------------------------------ | ------------------------------------- |
| `SUPABASE_ACCESS_TOKEN`     | All deploy workflows           | Supabase CLI auth token               |
| `SUPABASE_NONPROD_REF`      | deploy-test, deploy-acceptance | Non-prod Supabase project reference   |
| `SUPABASE_PROD_REF`         | deploy-production              | Production Supabase project reference |
| `VERCEL_TOKEN`              | deploy-production              | Vercel API token                      |
| `VERCEL_ORG_ID`             | deploy-production              | Vercel organization ID                |
| `VERCEL_PROJECT_ID`         | deploy-production              | Vercel project ID                     |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing cron workflows        | Production Supabase service role key  |
| `SUPABASE_PROJECT_REF`      | Existing cron workflows        | Production Supabase project reference |
| `NEXT_PUBLIC_SITE_URL`      | Existing cron workflows        | `https://app.rihlaah.nl`              |
| `CRON_SECRET`               | Existing cron workflows        | Production cron secret                |

### Verification Checklist (Phase 4)

- [ ] `develop` branch created from `main`
- [ ] Branch protection rules active on both `develop` and `main`
- [ ] Vercel domains configured: `test.rihlaah.nl`, `staging.rihlaah.nl`, `app.rihlaah.nl`
- [ ] Vercel environment variables scoped correctly per environment
- [ ] Non-prod Supabase project created with all migrations applied
- [ ] Non-prod Supabase project has all 20 edge functions deployed
- [ ] PR to `develop` triggers CI checks and passes
- [ ] Merge to `develop` triggers deploy-test workflow + `test.rihlaah.nl` is live
- [ ] PR to `main` triggers CI checks and passes
- [ ] Merge to `main` triggers deploy-acceptance + `staging.rihlaah.nl` is live
- [ ] Tag `v0.1.0` triggers deploy-production + `app.rihlaah.nl` is live
- [ ] Smoke tests pass on all three domains
- [ ] Existing cron workflows still function correctly

---

## PHASE 5: ARCHITECTURE REFACTOR

**Status: NEXT**
**Risk: MEDIUM-HIGH | Dependencies: Phase 1 + 2 + 3 + 4 complete**
**Safety nets in place:** CI catches regressions, OTAP enables controlled rollout, test scaffolding validates each sub-phase.

> **Detailed execution plan:** See [phase-5-refactor.md](./phase-5-refactor.md) for file-by-file steps, per-function refactoring detail, new service structure, and commit sequences for every module.

This is the largest phase. Broken into 6 sub-phases, each leaving the app in a working state. After each sub-phase: push to `develop`, verify on `test.rihlaah.nl`, then promote to `main` and verify on `staging.rihlaah.nl`.

**Rule:** Every file that moves to `src/` must be **fully refactored and passing all checks** before the commit. No debt carried forward.

**Additional enforcement in Phase 5F:**

- `eslint-plugin-project-structure` rule promoted from `'warn'` → `'error'` in `eslint.config.mjs`
- `folderStructure.mjs` updated for the new `src/` directory structure
- `check-folder-limits.py` runs with `--strict` flag in CI
- `continue-on-error: true` removed from lint, format:check, and check:folders CI steps

### Problems

| Issue                                                                     | Impact                                  |
| ------------------------------------------------------------------------- | --------------------------------------- |
| `lib/database.ts` — 264KB, 7500+ lines, ALL DB operations in one file     | Unmaintainable, untestable              |
| `lib/email.ts` — 988 lines with duplicate legacy + branded functions      | Code duplication, 14 exports            |
| Supabase admin client created in 30+ separate files                       | Inconsistent, no single source of truth |
| `lib/database.ts` imports browser client but runs server-side             | Potential auth issues                   |
| API routes mix validation + business logic + data access + error handling | Untestable, violates SRP                |
| Zod installed but unused in API routes (manual validation everywhere)     | Inconsistent, error-prone               |
| No `src/` directory — flat structure at root                              | Poor organization                       |

### Sub-phase 5A: `src/` Migration + Supabase Client Centralization

1. Create `src/` directory structure as defined in Target Folder Structure above
2. Move `app/`, `components/`, `lib/`, `emails/`, `middleware.ts` into `src/`
3. Update `tsconfig.json` path alias: `"@/*": ["./src/*"]`
4. Update `next.config.ts` if any paths reference moved files
5. Create `src/lib/supabase/` with:
   - `admin.ts` — singleton service-role client:

     ```typescript
     import { createClient } from '@supabase/supabase-js';

     let adminClient: ReturnType<typeof createClient> | null = null;

     export function getSupabaseAdmin() {
       if (adminClient) return adminClient;
       const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
       const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
       if (!url || !key) throw new Error('Missing Supabase environment variables');
       adminClient = createClient(url, key);
       return adminClient;
     }
     ```

   - `browser.ts` — browser client (anon key, for client components)
   - `server.ts` — server component client factory (per-request, uses cookies)
   - `index.ts` — re-exports all

6. Replace ALL 30+ inline `createClient(SUPABASE_SERVICE_ROLE_KEY)` calls to use `getSupabaseAdmin()`
7. Delete `lib/supabaseAdminClient.ts` after migration

**How to find all inline client creations:**

```bash
grep -rn "createClient.*SERVICE_ROLE" src/ --include="*.ts" --include="*.tsx"
```

Replace each with: `import { getSupabaseAdmin } from '@/lib/supabase/admin'`

8. Run `pnpm build` and `pnpm test` — verify everything still works
9. Deploy to Test environment, verify on `test.rihlaah.nl`

### Sub-phase 5B: Zod Validation Schemas

1. Create `src/lib/validations/` with schemas for each domain
2. Create `src/lib/helpers/api-validation.ts` — validation wrapper:

   ```typescript
   import { z } from 'zod';
   import { NextResponse } from 'next/server';

   export function validateBody<T extends z.ZodSchema>(
     schema: T,
     body: unknown,
   ): { success: true; data: z.infer<T> } | { success: false; response: NextResponse } {
     const result = schema.safeParse(body);
     if (!result.success) {
       return {
         success: false,
         response: NextResponse.json(
           { error: 'Validation failed', details: result.error.flatten().fieldErrors },
           { status: 400 },
         ),
       };
     }
     return { success: true, data: result.data };
   }
   ```

3. Add schemas for the 10 most critical API inputs first:
   - `booking.schema.ts` — booking create, checkout, cancel
   - `pilgrim.schema.ts` — pilgrim CRUD
   - `auth.schema.ts` — login, signup, password reset
   - `trip.schema.ts` — trip CRUD
   - `organization.schema.ts` — organization settings
   - `common.schema.ts` — shared patterns (UUID, email, phone, pagination)
4. Apply validation to the highest-traffic routes first: `booking/create`, `booking/checkout`, `pilgrims/[id]`

**Route handler pattern after validation:**

```typescript
export async function POST(req: Request) {
  const body = await req.json();
  const validation = validateBody(createBookingSchema, body);
  if (!validation.success) return validation.response;
  // ... use validation.data (fully typed)
}
```

### Sub-phase 5C: Split `database.ts` into Domain Repositories

Split 7500+ lines into ~11 files in `src/lib/repositories/`:

| Repository File               | Source in `database.ts`                                                             | Approximate Lines |
| ----------------------------- | ----------------------------------------------------------------------------------- | ----------------- |
| `organization.repository.ts`  | `organisatieService.*`                                                              | ~600              |
| `organizer.repository.ts`     | `organisatorService.*`                                                              | ~400              |
| `user.repository.ts`          | `userService.*`                                                                     | ~300              |
| `subscription.repository.ts`  | `subscriptionPlanService.*` + `organizationSubscriptionService.*`                   | ~500              |
| `trip.repository.ts`          | `tripService.*`                                                                     | ~800              |
| `pilgrim.repository.ts`       | `pilgrimService.*`                                                                  | ~700              |
| `guide.repository.ts`         | `guideService.*`                                                                    | ~400              |
| `group.repository.ts`         | `groupService.*`                                                                    | ~500              |
| `room.repository.ts`          | `roomTypeCountsService.*` + `roomAvailabilityService.*` + `roomAssignmentService.*` | ~600              |
| `booking.repository.ts`       | booking-related queries (extracted from API routes)                                 | ~400              |
| `trip-settings.repository.ts` | `tripSettingsService.*`                                                             | ~300              |

**Migration safety net:** Create `src/lib/repositories/index.ts` that re-exports all services under their original names:

```typescript
export * from './organization.repository';
export * from './organizer.repository';
// ... etc
```

Then update `database.ts` to become just: `export * from './repositories'`

This means ALL existing imports of `database.ts` continue working without changes. Once verified, gradually update import paths in consuming files to point directly to repositories.

**Each repository must:**

- Import `getSupabaseAdmin()` from `@/lib/supabase/admin` (NOT the browser client)
- Remove all `console.log` debug statements (Phase 1 S8)
- Return typed data (no `any` — use types from `@/lib/types/`)
- Use consistent error handling patterns

**Execution strategy:** Extract one repository at a time. After each extraction:

1. `pnpm build` — verify no type errors
2. `pnpm test` — verify existing tests pass
3. Manual smoke test the affected feature
4. Commit with descriptive message: `refactor: extract pilgrim.repository.ts from database.ts`
5. Push to `develop`, verify on `test.rihlaah.nl`

### Sub-phase 5D: Split `email.ts` into Modules

Split 988 lines into `src/lib/email/`:

| File                      | Content                                                              |
| ------------------------- | -------------------------------------------------------------------- |
| `client.ts`               | Resend singleton + `logEmailToDB` helper (uses `getSupabaseAdmin()`) |
| `booking-confirmation.ts` | `sendBrandedBookingConfirmation`                                     |
| `booking-cancellation.ts` | `sendBrandedBookingCancellation`                                     |
| `account-activation.ts`   | `sendBrandedActivationEmail`                                         |
| `password-reset.ts`       | `sendBrandedPasswordResetEmail`                                      |
| `invoice.ts`              | `sendBrandedInvoiceEmail`                                            |
| `payment-receipt.ts`      | `sendBrandedPaymentReceiptEmail`                                     |
| `payment-reminder.ts`     | `sendBrandedPaymentReminderEmail`                                    |
| `profile-reminder.ts`     | `sendBrandedProfileCompletionReminderEmail`                          |
| `guide-activation.ts`     | `sendGuideActivationEmail`                                           |
| `guide-added.ts`          | `sendBrandedGuideAddedEmail`                                         |
| `index.ts`                | Re-exports all                                                       |

**Remove legacy duplicates:** Delete `sendBookingConfirmation`, `sendActivationEmail`, `sendPasswordResetEmail`, `sendInvoiceEmail` (non-branded versions). Search for callers first:

```bash
grep -rn "sendBookingConfirmation\|sendActivationEmail\|sendPasswordResetEmail\|sendInvoiceEmail" src/ --include="*.ts" --include="*.tsx"
```

Migrate any remaining callers to the `sendBranded*` versions before deleting.

### Sub-phase 5E: Service Layer for Complex Routes

Create `src/lib/services/` for business logic extraction. Start with the most complex routes:

**`booking.service.ts`** — extracted from `api/booking/create/route.ts` (currently ~440 lines):

```typescript
// The route handler becomes:
export async function POST(req: Request) {
  const body = await req.json();
  const validation = validateBody(createBookingSchema, body);
  if (!validation.success) return validation.response;

  try {
    const result = await BookingService.create(validation.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError('Failed to create booking', error, 500);
  }
}

// The service contains all business logic:
// - Validate trip availability
// - Check room capacity
// - Calculate pricing
// - Create booking record
// - Send confirmation email
// - Trigger Stripe if applicable
```

**`payment.service.ts`** — extracted from checkout route:

- Stripe session creation
- Payment method validation
- Deposit vs full payment logic

**Route handler pattern after refactor:**

```
Parse request → Validate (Zod) → Call service → Return response
```

Each route handler should be 15-30 lines maximum. All business logic lives in services. All data access lives in repositories.

### Sub-phase 5F: Split Types + Cleanup

1. Split `lib/types.ts` (615 lines) into domain files in `src/lib/types/`:
   - `booking.types.ts`
   - `organization.types.ts`
   - `trip.types.ts`
   - `pilgrim.types.ts`
   - `subscription.types.ts`
   - `index.ts` — re-exports all (existing imports continue working)

2. Clean up root directory:
   - Move 200+ SQL files into `sql/migrations/`, `sql/debug/`, `sql/fixes/`
   - Move analysis docs into `docs/analysis/`
   - Delete empty/unused files

3. Final import path verification:
   ```bash
   pnpm build  # Must succeed
   pnpm test   # Must pass
   grep -rn "from '@/" src/ | grep -v "from '@/lib\|from '@/components\|from '@/app\|from '@/emails" | head -20
   # Should return nothing — all imports should use the new paths
   ```

### Verification Checklist (Phase 5)

After each sub-phase:

- [ ] `pnpm build` succeeds
- [ ] `pnpm test` passes
- [ ] `pnpm lint` passes
- [ ] Deploy to Test, smoke test on `test.rihlaah.nl`
- [ ] Promote to Acceptance, smoke test on `staging.rihlaah.nl`

After all sub-phases:

- [ ] `database.ts` no longer exists as a god file (or is just a re-export)
- [ ] `email.ts` no longer exists (replaced by `src/lib/email/`)
- [ ] All Supabase clients use `getSupabaseAdmin()` singleton
- [ ] No `console.log` debug statements remain
- [ ] All high-traffic routes use Zod validation
- [ ] Booking and payment routes use service layer pattern
- [ ] Manual smoke test: Login → Dashboard → Create booking → Payment flow → Email received

---

## PHASE 6: TESTING & HARDENING

**Risk: LOW-MEDIUM | Dependencies: Phase 5 complete (testable architecture)**

This is the true validation and hardening phase. The architecture from Phase 5 is now testable (separation of concerns, service layer, repositories). This phase provides full coverage, performance validation, and production-readiness sign-off.

### 6.1 Full Unit Test Coverage Expansion

**Target: 80%+ coverage on critical paths.**

| Priority | Test Target        | File Pattern                                         | Focus                                                |
| -------- | ------------------ | ---------------------------------------------------- | ---------------------------------------------------- |
| 1        | Validation schemas | `src/lib/validations/__tests__/*.test.ts`            | Every schema: valid input, invalid input, edge cases |
| 2        | API error helper   | `src/lib/helpers/__tests__/api-error.test.ts`        | Dev vs prod behavior, all error types                |
| 3        | Rate limiter       | `src/lib/helpers/__tests__/rate-limit.test.ts`       | Window reset, burst detection, IP extraction         |
| 4        | Booking service    | `src/lib/services/__tests__/booking.service.test.ts` | Create, checkout, cancel, edge cases                 |
| 5        | Payment service    | `src/lib/services/__tests__/payment.service.test.ts` | Stripe session, deposit calc, refund                 |
| 6        | Email dispatch     | `src/lib/email/__tests__/*.test.ts`                  | Each template renders, Resend called correctly       |
| 7        | Repositories       | `src/lib/repositories/__tests__/*.test.ts`           | Query construction, error handling                   |
| 8        | Utility helpers    | `src/lib/helpers/__tests__/*.test.ts`                | Role utils, trip utils, pure functions               |

**Mocking strategy:**

- Mock Supabase client for repository tests (use `vi.mock('@/lib/supabase/admin')`)
- Mock repositories for service tests
- Mock services for API route integration tests
- Never mock in E2E tests (those hit real infrastructure)

### 6.2 Integration Test Coverage for Core Flows

**Target: 50%+ coverage on API routes.**

Test API route handlers with mocked services:

| Flow               | Test File                                              | What to Test                                                                                 |
| ------------------ | ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| Booking creation   | `src/app/api/booking/create/__tests__/route.test.ts`   | Valid booking, invalid input (400), auth failure (401), rate limit (429), server error (500) |
| Booking checkout   | `src/app/api/booking/checkout/__tests__/route.test.ts` | Stripe session creation, payment method validation                                           |
| Auth login         | `src/app/api/auth/__tests__/route.test.ts`             | Valid credentials, invalid credentials, locked account                                       |
| Pilgrim CRUD       | `src/app/api/pilgrims/__tests__/route.test.ts`         | Create, read, update, delete, authorization                                                  |
| Admin finance      | `src/app/api/admin/finance/__tests__/route.test.ts`    | Dashboard data, export, date range filtering                                                 |
| Internal endpoints | `src/app/api/internal/__tests__/route.test.ts`         | ADMIN_SECRET validation, missing secret (403)                                                |
| Cron endpoints     | `src/app/api/cron/__tests__/route.test.ts`             | CRON_SECRET validation, job execution                                                        |
| Health check       | `src/app/api/health/__tests__/route.test.ts`           | Returns 200 with status ok                                                                   |

### 6.3 Full E2E Regression Coverage

**Target: All critical user journeys covered.**

| Test File                         | Journey                 | Steps                                                       |
| --------------------------------- | ----------------------- | ----------------------------------------------------------- |
| `e2e/booking-flow.spec.ts`        | Public booking          | Homepage → Select trip → Fill form → Payment → Confirmation |
| `e2e/admin-dashboard.spec.ts`     | Admin login + dashboard | Login → View dashboard → Finance tab → Export               |
| `e2e/organizer-dashboard.spec.ts` | Organizer flow          | Login → View trips → Manage pilgrims → Send emails          |
| `e2e/auth-flow.spec.ts`           | Full auth cycle         | Signup → Activate → Login → Forgot password → Reset → Login |
| `e2e/payment-flow.spec.ts`        | Payment scenarios       | Deposit payment → Full payment → Cash payment → Refund      |
| `e2e/pilgrim-management.spec.ts`  | Pilgrim CRUD            | Add pilgrim → Edit profile → Assign room → Remove           |

**Playwright configuration for CI:**

- Run against `test.rihlaah.nl` (deployed Test environment)
- Use Stripe test mode for payment flows
- Capture screenshots on failure
- Record video on first retry

### 6.4 Performance Validation

**Expand k6 tests to cover realistic load scenarios:**

| Test File                | Scenario                            | Virtual Users  | Duration | Thresholds                 |
| ------------------------ | ----------------------------------- | -------------- | -------- | -------------------------- |
| `perf/login-load.js`     | Login page load                     | 200 concurrent | 3 min    | p95 < 2s, < 5% errors      |
| `perf/booking-flow.js`   | Full booking creation               | 50 concurrent  | 5 min    | p95 < 5s, < 1% errors      |
| `perf/api-health.js`     | API health check                    | 500 concurrent | 2 min    | p95 < 500ms, < 0.1% errors |
| `perf/dashboard-load.js` | Dashboard page load (authenticated) | 100 concurrent | 3 min    | p95 < 3s, < 5% errors      |

**Run against:** `staging.rihlaah.nl` (Acceptance environment) to test with production-like infrastructure.

### 6.5 Stability Testing

- **Error recovery:** Simulate Supabase outage (wrong URL) — verify graceful error messages
- **Edge cases:** Empty database, maximum pilgrim count, concurrent bookings for last room
- **Data integrity:** Create booking → cancel → verify all related records updated consistently
- **Session handling:** Expired sessions, concurrent sessions, role switching

### 6.6 Security Checks

- **Dependency audit:** `pnpm audit` — zero critical/high vulnerabilities
- **OWASP Top 10 validation:**
  - SQL injection: Supabase client parameterizes queries, but verify no raw SQL
  - XSS: Verify CSP blocks inline scripts, React escapes output
  - CSRF: Verify Supabase auth uses httpOnly cookies
  - Broken auth: Verify middleware blocks unauthenticated access to protected routes
  - Insecure deserialization: Verify Zod validates all API inputs
- **Gitleaks re-scan:** Full history scan after architecture refactor
- **Rate limiting verification:** Confirm all public endpoints are rate-limited
- **Secret management:** Verify no secrets in client bundles (`grep -r 'sk_live\|SERVICE_ROLE' .next/`)

### 6.7 Production-Readiness Checklist

Before tagging `v1.0.0`:

**Code quality:**

- [ ] `pnpm lint` passes with zero warnings
- [ ] `pnpm type-check` passes
- [ ] `pnpm build` succeeds
- [ ] No `any` types in critical paths (services, repositories, API routes)
- [ ] No `console.log` statements (only `console.error` in catch blocks)

**Testing:**

- [ ] `pnpm test` passes — all unit + integration tests green
- [ ] `pnpm test:e2e` passes — all E2E tests green on `staging.rihlaah.nl`
- [ ] `pnpm test:perf` passes — all k6 thresholds met on `staging.rihlaah.nl`
- [ ] Test coverage report generated and reviewed

**Infrastructure:**

- [ ] All OTAP environments verified and accessible
- [ ] Environment variables correct per environment (double-check Stripe live vs test)
- [ ] Supabase migrations in sync across all projects
- [ ] Edge functions deployed to all Supabase projects
- [ ] GitHub Actions workflows all green
- [ ] Branch protection rules active

**Security:**

- [ ] Gitleaks scan clean
- [ ] `pnpm audit` — no critical vulnerabilities
- [ ] Security headers present on production (`curl -I https://app.rihlaah.nl`)
- [ ] Rate limiting active on all public endpoints
- [ ] No secrets exposed in client-side bundles

**Operational:**

- [ ] Cron workflows functioning (abandoned bookings, reminders, status updates)
- [ ] Stripe webhooks verified on production Supabase project
- [ ] Email delivery verified via Resend dashboard
- [ ] Error monitoring in place (Vercel logs or external service)
- [ ] Manual smoke test passes: Login → Dashboard → Create booking → Payment → Email → Cancel

---

## Phase Dependency Graph

```
Phase 1 (Security)             ← MUST be first. Live vulnerabilities. [PR #6]
    │
    v
Phase 2 (Tooling & DX)        ← Foundation: ESLint, Prettier, scripts, Husky
    │
    v
Phase 3 (Test Infra Setup)    ← Scaffolding: Vitest, Playwright, k6. CI readiness.
    │
    v
Phase 4 (Infrastructure/OTAP) ← Full pipeline: OTAP street, CI/CD, branch model.
    │                            After this, every change flows through D → T → A → P.
    v
Phase 5 (Architecture)        ← Biggest phase. src/ migration, god file split, service layer.
    │                            Now protected by: CI catches regressions, OTAP enables rollout,
    │                            test scaffolding validates each sub-phase.
    v
Phase 6 (Test & Hardening)    ← Full coverage. Regression. Performance. Security. Sign-off.
                                 Production-readiness gate before v1.0.0 tag.
```

---

## Risk Register

| Risk                                             | Probability | Impact   | Mitigation                                                                                                                                              |
| ------------------------------------------------ | ----------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Breaking booking flow during Phase 5             | HIGH        | CRITICAL | Deploy each sub-phase to Test first. Smoke test after each extraction. OTAP catches issues before production.                                           |
| `src/` migration breaks all imports              | MEDIUM      | HIGH     | Update tsconfig path alias first. CI `pnpm build` catches broken imports.                                                                               |
| Supabase client swap causes auth issues          | MEDIUM      | HIGH     | Test each route individually. Keep old files as fallback until verified on Test environment.                                                            |
| Supabase migration drift between environments    | HIGH        | HIGH     | Always run migrations via CI workflows, never manually. Version control all migrations.                                                                 |
| Edge function secrets misconfigured per env      | MEDIUM      | CRITICAL | Create secrets checklist. Verify after every new edge function deployment.                                                                              |
| ESLint auto-fix changes logic                    | LOW         | MEDIUM   | Review all auto-fix diffs carefully before committing.                                                                                                  |
| `database.ts` split causes import errors         | MEDIUM      | MEDIUM   | Re-export `index.ts` for backwards compatibility. CI catches broken imports.                                                                            |
| Rate limiting blocks legitimate users            | MEDIUM      | MEDIUM   | Start generous (60 req/min). Monitor before tightening.                                                                                                 |
| Tag created on wrong branch                      | LOW         | MEDIUM   | `validate-tag` job in deploy-production.yml checks tag is on `main`.                                                                                    |
| Vercel auto-deploy races with Supabase migration | MEDIUM      | MEDIUM   | Supabase deploy workflow runs on same push event. Brief schema mismatch window exists. Run migrations before deploying code that depends on new schema. |
| Cron workflows accidentally targeting non-prod   | LOW         | HIGH     | Cron workflow secrets are in GitHub Secrets (production only). Do NOT parameterize them.                                                                |

---

## Verification Plan

After each phase, verify:

| Check                                         | Phase 1+ | Phase 2+ | Phase 3+ | Phase 4+ | Phase 5+ | Phase 6+ |
| --------------------------------------------- | -------- | -------- | -------- | -------- | -------- | -------- |
| `pnpm build` succeeds                         | x        | x        | x        | x        | x        | x        |
| Manual smoke test (login → booking → payment) | x        | x        | x        | x        | x        | x        |
| `pnpm type-check` passes                      |          | x        | x        | x        | x        | x        |
| `pnpm lint` passes                            |          | x        | x        | x        | x        | x        |
| `pnpm test` passes                            |          |          | x        | x        | x        | x        |
| `pnpm test:e2e` passes                        |          |          | x        | x        | x        | x        |
| CI pipeline passes on PR                      |          |          |          | x        | x        | x        |
| Deploy to Test succeeds                       |          |          |          | x        | x        | x        |
| Deploy to Acceptance succeeds                 |          |          |          | x        | x        | x        |
| Gitleaks scan clean                           | x        | x        | x        | x        | x        | x        |
| `pnpm test:perf` thresholds met               |          |          |          |          |          | x        |
| Production-readiness checklist complete       |          |          |          |          |          | x        |
