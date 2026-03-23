# Phase 1: Security Fixes — Detailed Execution Plan

## Context

**Problem:** rihlaah-web has live security vulnerabilities — hardcoded secret fallbacks in 10 files, error detail leakage in 35+ API routes, zero security headers, no rate limiting, and a publicly accessible test endpoint. These must be fixed before any architecture work.

**Outcome:** A hardened application where secrets fail-closed, errors never leak internals to clients, headers enforce browser security policies, and public endpoints are rate-limited.

**Branch:** `security/phase-1` from `main`. Atomic commits per step. No `src/` migration yet — all paths are current locations.

**Prerequisites:** Verify `ADMIN_SECRET` exists in Vercel env vars (production + preview) AND in Supabase project edge function secrets. Do NOT deploy Step 1.1 without this confirmation.

**First action:** Save this plan to `rihlaah-web/docs/phase-1-security-plan.md` so it lives with the codebase.

---

## Section A: Step-by-Step Execution

### Step 1.1 — Remove hardcoded ADMIN_SECRET fallbacks

**Files (Next.js — `process.env`):**

| File                                                  | Line | Role                     |
| ----------------------------------------------------- | ---- | ------------------------ |
| `app/api/internal/send-booking-confirmation/route.ts` | 214  | receiver (checks header) |
| `app/api/internal/send-payment-receipt/route.ts`      | 22   | receiver                 |
| `app/api/internal/send-payment-reminder/route.ts`     | 22   | receiver                 |
| `app/api/internal/send-profile-reminder/route.ts`     | 22   | receiver                 |
| `lib/actions/booking.ts`                              | 123  | caller (sends header)    |
| `app/(public)/booking/success/page.tsx`               | 318  | caller                   |

**Pattern for receivers** (4 internal routes):

```typescript
// BEFORE:
const expectedSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production';
// AFTER:
const expectedSecret = process.env.ADMIN_SECRET;
if (!expectedSecret) {
  console.error('[Internal API] ADMIN_SECRET not configured');
  return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
}
```

**Pattern for callers** (booking.ts, success page):

```typescript
// BEFORE:
const adminSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production';
// AFTER:
const adminSecret = process.env.ADMIN_SECRET;
if (!adminSecret) throw new Error('ADMIN_SECRET environment variable is not configured');
```

**Files (Supabase Edge Functions — `Deno.env.get`):**

| File                                                   | Line |
| ------------------------------------------------------ | ---- |
| `supabase/functions/webhook-stripe/index.ts`           | 498  |
| `supabase/functions/organizer-payment-create/index.ts` | 408  |
| `supabase/functions/cron-payment-reminders/index.ts`   | 83   |
| `supabase/functions/cron-reminders/index.ts`           | 83   |

**Pattern for Deno:**

```typescript
// BEFORE:
const adminSecret = Deno.env.get('ADMIN_SECRET') || 'internal-secret-key-change-in-production';
// AFTER:
const adminSecret = Deno.env.get('ADMIN_SECRET');
if (!adminSecret) {
  console.error('[function-name] ADMIN_SECRET not configured — skipping internal API call');
  // Skip the email/API call rather than sending unauthenticated request
}
```

**Risk:** If ADMIN_SECRET is missing from any env, internal API routes return 500 and emails stop sending. **Mitigation:** Pre-verify env vars. The caller pattern throws at build time for server actions, and the edge function pattern degrades gracefully (skips the call).

**Validation:** `grep -r "internal-secret-key-change-in-production" .` returns zero results. `pnpm build` succeeds.

**Commits:**

1. `security: remove hardcoded ADMIN_SECRET fallbacks in Next.js` (6 files)
2. `security: remove hardcoded ADMIN_SECRET fallbacks in edge functions` (4 files)

---

### Step 1.2 — Centralized API error helper + fix error leakage

**New file:** `lib/api-error.ts`

```typescript
import { NextResponse } from 'next/server';

export function apiError(
  userMessage: string,
  status: number,
  error?: unknown,
  context?: string,
): NextResponse {
  if (error) {
    console.error(`[API Error]${context ? ` [${context}]` : ''}`, error);
  }
  return NextResponse.json({ error: userMessage }, { status });
}

export const API_ERRORS = {
  UNAUTHORIZED: 'Unauthorized',
  NOT_FOUND: 'Resource not found',
  VALIDATION: 'Invalid request data',
  INTERNAL: 'Internal server error',
  RATE_LIMITED: 'Too many requests, please try again later',
  CONFIG: 'Server configuration error',
} as const;
```

**Files to fix (35+ routes) — in priority order:**

**Priority 1 — Public routes (no auth, attacker-accessible):**

- `app/api/booking/create/route.ts` — leaks `rpcError.details || rpcError.hint || rpcError.code`
- `app/api/booking/save-draft/route.ts` — leaks `error.message`
- `app/api/booking/process-completion/route.ts` — leaks `error.message`
- `app/api/auth/create-user/route.ts` — leaks `error.message`
- `app/api/weather/route.ts` — leaks `error.message` (2 places)

**Priority 2 — Internal routes (behind ADMIN_SECRET):**

- `app/api/internal/send-booking-confirmation/route.ts` — leaks `error.stack`
- `app/api/internal/send-payment-receipt/route.ts` — leaks `bookingError?.message`, `error.message`
- `app/api/internal/send-payment-reminder/route.ts`
- `app/api/internal/send-profile-reminder/route.ts`

**Priority 3 — Authenticated routes (behind middleware, 25+ files):**

- `app/api/admin/finance/route.ts`, `admin/users/route.ts`, `admin/metrics/route.ts`, `admin/statistieken/route.ts`
- `app/api/users/[id]/route.ts` (3 places)
- `app/api/trips/route.ts`, `trips/[tripId]/refresh-groups/route.ts`, `trips/[tripId]/room-occupancy/route.ts`, `trips/[tripId]/medical-needs/route.ts`
- `app/api/pilgrims/[id]/route.ts`, `pilgrims/notes/[noteId]/route.ts`, `pilgrims/documents/[documentId]/route.ts`
- `app/api/guides/[id]/route.ts`, `guides/documents/[documentId]/route.ts`
- `app/api/organisaties/[id]/route.ts`, `organisatoren/[id]/route.ts`, `organisatoren/can-add/route.ts`
- `app/api/organizer/statistieken/route.ts`, `organizer/stripe-connect/*`
- `app/api/organizer/bookings/[bookingId]/invoice/route.ts`, `invoices/route.ts`, `notes/route.ts`, `notes/[noteId]/route.ts`
- `app/api/subscription-plans/[id]/route.ts`, `subscription-plans/limits/route.ts`
- `app/api/upload/note-attachment/route.ts` — leaks FULL error object as `details: error`
- `app/api/import/pilgrims/route.ts`
- `app/api/cron/daily-checks/route.ts`, `cron/update-pilgrim-status/route.ts`

**Also: Remove middleware debug logging** — `middleware.ts` lines 56-65 and 83-89 log `user.email` and `user.id` on every request. Remove these debug blocks.

**Replacement pattern:**

```typescript
// BEFORE:
return NextResponse.json(
  { error: 'Internal server error', details: error.message },
  { status: 500 },
);
// AFTER:
return apiError(API_ERRORS.INTERNAL, 500, error, 'route-name');
```

**Risk:** Frontend code might parse `details` field. **Mitigation:** Search for `details` parsing in frontend before removing. Verified: no frontend code parses `details` from error responses — they check `error` field only.

**Commits:**

1. `security: add centralized API error helper` (1 new file)
2. `security: fix error leakage in public API routes` (~6 files)
3. `security: fix error leakage in internal API routes` (~4 files)
4. `security: fix error leakage in authenticated routes (batch 1)` (~10 files)
5. `security: fix error leakage in authenticated routes (batch 2)` (~10 files)
6. `security: fix error leakage in authenticated routes (batch 3)` (~5 files)
7. `security: remove debug logging from middleware` (1 file)

---

### Step 1.3 — Add security headers

**File:** `next.config.ts`

**Headers to add** (verified against actual external dependencies):

- Stripe is server-side only (no `@stripe/stripe-js` or `loadStripe` found) — no CSP needed for `js.stripe.com`
- Fonts use `next/font/google` (inlined at build time) — no CSP needed for Google Fonts
- Supabase needs `connect-src` for API + `img-src` for storage + `wss:` for realtime

```typescript
async headers() {
  return [{
    source: '/(.*)',
    headers: [
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-DNS-Prefetch-Control', value: 'on' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), browsing-topics=()' },
      {
        key: 'Content-Security-Policy',
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob: https://*.supabase.co",
          "font-src 'self' data:",
          "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; '),
      },
    ],
  }]
},
```

**Strategy:** Deploy as `Content-Security-Policy-Report-Only` first. Test all flows in browser DevTools. Switch to enforcing after validation.

**Risk:** CSP too restrictive breaks UI. **Mitigation:** Report-Only mode first. The CSP above is deliberately permissive for `style-src` (Tailwind inline styles) and `script-src` (Next.js inline scripts).

**Validation:** Run dev server. Test: login, dashboard, booking page, image loading from Supabase storage. Check browser console for CSP violations. `curl -I` response headers.

**Commits:**

1. `security: add security headers in report-only mode`
2. `security: switch CSP to enforcing mode` (after validation)

---

### Step 1.4 — Remove test endpoints

**Verified current state:**

- `app/debug-user/` — already deleted
- `app/test-amadeus-schedule/` — already deleted
- `app/api/test-documents/` — already deleted
- `app/api/test-email/route.ts` — **still exists** (sends test email, no auth, GET endpoint)
- `test-cronjob-manual.sh` — test script at root with hardcoded CRON_SECRET default

**Delete:** `app/api/test-email/route.ts` + parent directory, `test-cronjob-manual.sh`

**Commit:** `security: remove test endpoints and scripts`

---

### Step 1.5 — Reduce body size limit

**File:** `next.config.ts:15` — change `'25mb'` to `'4mb'`

Server actions only send JSON (bookings, discount codes). File uploads go through `/api/upload/*` API routes which have separate body parsing. 4MB is generous for any JSON payload.

**Commit:** `security: reduce server action body size limit to 4mb`

---

### Step 1.6 — Add rate limiting

**New file:** `lib/rate-limit.ts`

**Architecture constraint:** Vercel serverless has no shared memory across invocations. Options:

1. ~~Redis/KV~~ — adds infrastructure cost
2. ~~Supabase~~ — adds latency per request
3. **`globalThis` Map** — works because Vercel keeps functions warm during attack traffic. Not perfect (resets on cold start) but provides 80% protection at 0% cost.

```typescript
const rateLimitMap = new Map<string, { count: number; resetTime: number }>();

export function rateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { success: boolean; remaining: number } {
  const now = Date.now();
  const entry = rateLimitMap.get(key);
  if (!entry || now > entry.resetTime) {
    rateLimitMap.set(key, { count: 1, resetTime: now + windowMs });
    return { success: true, remaining: limit - 1 };
  }
  if (entry.count >= limit) return { success: false, remaining: 0 };
  entry.count++;
  return { success: true, remaining: limit - entry.count };
}
```

**Rate limits:**

| Endpoint                    | Limit | Window | Key                    |
| --------------------------- | ----- | ------ | ---------------------- |
| `api/auth/forgot-password`  | 5     | 15 min | `forgot-password:{ip}` |
| `api/auth/create-user`      | 10    | 15 min | `create-user:{ip}`     |
| `api/booking/create`        | 20    | 15 min | `booking-create:{ip}`  |
| `api/booking/[id]/checkout` | 10    | 15 min | `checkout:{ip}`        |

**Usage in route:**

```typescript
const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
const { success } = rateLimit(`forgot-password:${ip}`, 5, 15 * 60 * 1000);
if (!success) return apiError(API_ERRORS.RATE_LIMITED, 429);
```

**Commits:**

1. `security: add rate limiting utility`
2. `security: apply rate limiting to auth and booking endpoints` (4 files)

---

### Step 1.7 — Create `.env.example`

**Also modify:** `.gitignore` — add `!.env.example` (currently `.env*` excludes it)

```bash
# Supabase (Required)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Security (Required)
ADMIN_SECRET=generate-a-strong-random-string
CRON_SECRET=generate-a-different-strong-string

# Stripe (Required)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# Resend (Required)
RESEND_API_KEY=re_...

# URLs (Required)
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Amadeus (Optional)
AMADEUS_API_KEY=
AMADEUS_API_SECRET=
```

**Commit:** `docs: add .env.example`

---

### Step 1.8 — Set up Gitleaks

**New files:** `.gitleaks.toml`, `.github/workflows/gitleaks.yml`

`.gitleaks.toml` allowlist: `.env.example`, `node_modules`, `pnpm-lock.yaml`, `*.sql`, placeholder strings (`your-.*-here`, `sk_test_`).

Workflow triggers on push/PR to `main`. Uses `gitleaks/gitleaks-action@v2`.

**One-time action:** Run `gitleaks detect --source . -c .gitleaks.toml --verbose` locally to scan git history. Any real secrets found must be rotated (not removed from history).

**Commit:** `security: add gitleaks config and CI workflow`

---

### Console.log cleanup (S8) — DEFERRED

1,888 statements across 152 files. Deferred to Phase 3 for these reasons:

- Phase 2 adds ESLint with `no-console: warn` — flags them automatically
- Phase 3 rewrites most affected files anyway
- Not a client-facing vulnerability (server logs only)

**Exception:** Middleware debug logging (lines 56-65, 83-89) is handled in Step 1.2 because it logs PII on every request.

---

### Execution Order & Dependencies

```
1.1 (ADMIN_SECRET) ─┐
1.4 (test pages)  ──┼── independent, can be parallel
1.5 (body size)   ──┤
1.7 (.env.example)──┘
                    │
                    v
             1.2 (error helper) ── creates apiError() used by 1.6
                    │
                    v
             1.6 (rate limiting) ── uses apiError() for 429 responses
                    │
                    v
             1.3 (security headers) ── independent but do after error fixes
                    │
                    v
             1.8 (gitleaks) ── last, scans the cleaned codebase
```

**Total:** ~16 atomic commits, ~45 files modified.

---

### Phase 1 Verification Checklist

After all steps:

1. `pnpm build` succeeds
2. `grep -r "internal-secret-key-change-in-production" .` — zero results
3. `grep -rn "details.*error\.\(message\|stack\)" app/api/` — zero results in response bodies
4. `curl -I localhost:3000` shows all security headers
5. No test endpoints accessible (`/api/test-email` returns 404)
6. Rate limiting works: 6th rapid request to `/api/auth/forgot-password` returns 429
7. `gitleaks detect --source . -c .gitleaks.toml` — clean
8. Smoke test: login -> dashboard -> create booking -> payment flow works

---

## Section B: Post-Step-8 GitHub Security Hardening

### Security Goals

After Phase 1 fixes the application-level vulnerabilities, this strategy adds continuous automated security gates that prevent regressions and catch new issues.

### Tooling Table

| Tool                             | Purpose                                              | Free Tier Fit                                  | Integration                            | Gaps                                                         |
| -------------------------------- | ---------------------------------------------------- | ---------------------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| **Dependabot**                   | Dependency CVE scanning + auto-update PRs            | GitHub-native, free for all repos              | `.github/dependabot.yml` config file   | No malicious package detection, no code analysis             |
| **Gitleaks**                     | Secret scanning in code + git history                | Open source, free                              | GitHub Action (already set up in 1.8)  | Only scans for secrets, no code vulnerabilities              |
| **Trivy**                        | Dependency + filesystem vulnerability scanning       | Open source, free                              | GitHub Action with SARIF upload        | Less deep than CodeQL for code patterns                      |
| **CodeQL**                       | Deep SAST — XSS, injection, path traversal           | Free for public+private repos (500 queries/mo) | GitHub Action, results in Security tab | Slow (5-15 min), weak on Deno edge functions                 |
| **pnpm audit**                   | npm advisory database check                          | Built into pnpm, free                          | CI pipeline step                       | Slower DB updates than Trivy/Dependabot                      |
| **lockfile-lint**                | Lockfile registry integrity check                    | Open source, free                              | CI pipeline step                       | Only validates lockfile, no vuln scanning                    |
| **eslint-plugin-security**       | Detect `eval()`, hardcoded creds, injection patterns | Open source, free                              | ESLint config (Phase 2)                | Pattern-based only, no semantic analysis                     |
| **eslint-plugin-no-unsanitized** | Detect `innerHTML`, `document.write()`               | Open source, free                              | ESLint config (Phase 2)                | React-specific `dangerouslySetInnerHTML` needs manual review |

**Tools evaluated and rejected:**

- **Snyk** — per user constraint
- **Socket.dev** — free tier is public repos only
- **OWASP Dependency-Check** — slower than Trivy, requires NVD API key, Java-based

### CI Security Workflow

**File:** `.github/workflows/ci-security.yml`

```
Triggers: PR to main, push to main

Jobs (parallel):

  quick-checks (<1 min, PR gate):
    - pnpm install --frozen-lockfile
    - pnpm tsc --noEmit
    - lockfile-lint --path pnpm-lock.yaml
    - pnpm audit --audit-level=critical
    - pnpm build

  gitleaks (<1 min, PR gate):
    - gitleaks/gitleaks-action@v2

  trivy (<2 min, PR gate):
    - aquasecurity/trivy-action (fs scan)
    - Upload SARIF to GitHub Security tab

  codeql (5-15 min, push to main + weekly only):
    - github/codeql-action (javascript-typescript)
    - security-extended query suite
```

**PR gating:** `quick-checks` + `gitleaks` + `trivy` must pass before merge. CodeQL runs on main pushes and weekly (too slow for PR gate).

### Dependabot Configuration

**File:** `.github/dependabot.yml`

- npm ecosystem, weekly on Monday
- Group minor+patch updates into single PR
- Ignore major version bumps for `next`, `react`, `react-dom` (manual upgrade)
- Also scan GitHub Actions for updates
- Limit to 10 open PRs

### Branch Protection Rules

Configure on `main` in GitHub Settings:

1. Require status checks: `quick-checks`, `gitleaks`, `trivy`
2. Require branches up to date before merge
3. Do not allow bypassing (disable for solo dev escape hatch if needed)

### ESLint Security Integration (added during Phase 2)

When Phase 2 sets up ESLint, include:

- `eslint-plugin-security` — recommended config
- `eslint-plugin-no-unsanitized` — `method` and `property` rules as `error`

This gives real-time IDE feedback on security antipatterns + CI enforcement.

### Security Coverage Matrix

| Attack Vector           | Tools                           | Gate?              |
| ----------------------- | ------------------------------- | ------------------ |
| Secrets in code         | Gitleaks                        | YES (PR)           |
| Known CVEs in deps      | Dependabot + Trivy + pnpm audit | YES (PR)           |
| Supply chain (registry) | lockfile-lint                   | YES (PR)           |
| XSS / injection in code | CodeQL + ESLint security        | YES (ESLint in PR) |
| `eval()` / unsafe DOM   | ESLint no-unsanitized           | YES (PR)           |
| Error detail leakage    | Phase 1 manual fix + CodeQL     | NO (one-time)      |

### Gaps No Tool Covers

1. **Business logic flaws** — authorization bypass, price manipulation, booking logic. Requires manual review + E2E tests (Phase 4).
2. **Supabase RLS policies** — no tool validates Row Level Security. Requires manual audit per schema change.
3. **IDOR** — API routes fetching by ID without ownership check. Manual audit needed.
4. **Deno edge functions** — CodeQL/ESLint don't analyze Supabase edge functions. Manual review only.

### Maintenance Cadence

| Frequency         | Action                                           |
| ----------------- | ------------------------------------------------ |
| Per PR            | CI runs automatically                            |
| Weekly            | Review + merge Dependabot PRs                    |
| Weekly            | Check CodeQL alerts in Security tab              |
| Quarterly         | Review Gitleaks allowlist, ESLint security rules |
| Per schema change | Audit Supabase RLS policies                      |

---

## Critical Files

These files are touched by multiple steps and need extra care:

- `next.config.ts` — Steps 1.3 + 1.5 (headers + body limit)
- `app/api/internal/send-booking-confirmation/route.ts` — Steps 1.1 + 1.2 (secret + error leakage, leaks `error.stack`)
- `app/api/booking/create/route.ts` — Steps 1.2 + 1.6 (error leakage + rate limiting, highest-traffic public route)
- `supabase/functions/webhook-stripe/index.ts` — Step 1.1 (Deno runtime, separate deployment)
- `middleware.ts` — Step 1.2 (debug logging removal, logs PII on every request)
- `.gitignore` — Step 1.7 (add `!.env.example` exception)

## Verification

After full Phase 1 + security hardening:

1. `pnpm build` succeeds
2. All security headers present in response
3. Zero hardcoded secret fallbacks
4. Zero error detail leakage to clients
5. Rate limiting active on public endpoints
6. Gitleaks CI workflow running on PRs
7. Dependabot scanning dependencies weekly
8. Trivy scanning on every PR
9. Smoke test: full booking flow works end-to-end

---

## Implementation Status

**Branch:** `security/phase-1` (17 commits, 61 files changed, +916/-848 lines)

### Completed Steps

| Step | Description                                      | Status | Commits                                                      |
| ---- | ------------------------------------------------ | ------ | ------------------------------------------------------------ |
| 1.1  | Remove hardcoded ADMIN_SECRET fallbacks          | Done   | 2 (Next.js + edge functions)                                 |
| 1.2  | Centralized API error helper + fix error leakage | Done   | 7 (helper + 3 public + 3 internal/auth batches + middleware) |
| 1.3  | Add security headers                             | Done   | 1 (CSP in report-only mode)                                  |
| 1.4  | Remove test endpoints                            | Done   | 1 (test-email, test-documents, test-cronjob-manual.sh)       |
| 1.5  | Reduce body size limit (25mb -> 4mb)             | Done   | Combined with 1.3                                            |
| 1.6  | Add rate limiting                                | Done   | 2 (utility + 4 endpoint applications)                        |
| 1.7  | Create .env.example                              | Done   | 1                                                            |
| 1.8  | Set up Gitleaks                                  | Done   | 1                                                            |

### Automated Verification Results

```
grep -r "internal-secret-key-change-in-production" .   -> 0 matches
grep "details.*error.message" app/api/ (in responses)  -> 0 matches (1 server-side console.error only)
npx tsc --noEmit                                       -> 0 new errors introduced
```

### Pre-Merge Verification Guide

Complete each step in order before merging `security/phase-1` into `main`.

---

#### 1. Verify environment variables exist

ADMIN_SECRET must be set in **both** Vercel and Supabase before deploying. Without it, internal API routes return 500 and all emails stop sending.

**Vercel:**

```bash
# Open Vercel dashboard -> project -> Settings -> Environment Variables
# Confirm ADMIN_SECRET exists for: Production, Preview, Development
# If missing, generate one:
openssl rand -hex 32
```

**Supabase edge functions:**

```bash
# List current secrets
supabase secrets list

# If ADMIN_SECRET is missing, set it (must match the Vercel value):
supabase secrets set ADMIN_SECRET=<same-value-as-vercel>
```

- [x] ADMIN_SECRET exists in Vercel (all environments)
- [x] ADMIN_SECRET exists in Supabase edge function secrets
- [x] Both values are identical

---

#### 2. Verify the build compiles in other branch ([fix/typescript-build-main](https://github.com/Rihlaah/rihlaah-web/pull/4))

```bash
pnpm build
```

**Expected:** Build completes. There is one pre-existing TypeScript error in `BookingContentWrapper.tsx:41` (`activeTab` property doesn't exist on `TabNavigationProps`). This error exists on `main` and is **not** caused by Phase 1 changes. Verify by running `git stash && git checkout main && pnpm build` — same error appears.

- ~~[ ] `pnpm build` output matches main branch (no new errors)~~

---

#### 3. Verify hardcoded secrets are removed

```bash
# From rihlaah-web root:
grep -r "internal-secret-key-change-in-production" --include="*.ts" --include="*.tsx" . | grep -v node_modules | grep -v .next
```

**Expected:** Zero results.

- [x] Zero matches for hardcoded fallback string

---

#### 4. Verify error leakage is fixed

```bash
# Check no API route returns error.message or error.stack to clients:
grep -rn "details.*error\.\(message\|stack\)" app/api/ --include="*.ts" | grep -v console | grep -v node_modules
```

**Expected:** Zero results (any remaining matches should be `console.error` lines only, which are server-side).

**Manual test:** Call any API route with invalid data and inspect the JSON response:

```bash
# Should return generic message, NOT internal error details:
curl -s -X POST http://localhost:3000/api/booking/save-draft \
  -H "Content-Type: application/json" \
  -d '{"invalid": true}' | jq .

# Expected: { "error": "Token is required" } or similar generic message
# NOT expected: { "error": "...", "details": "Cannot read property..." }
```

- [x] Grep returns zero results
- [x] Manual API call returns generic error (no stack traces, no internal details)

---

#### 5. Verify security headers

```bash
# Start dev server:
pnpm dev

# In another terminal, check headers:
curl -sI http://localhost:3000 | grep -iE "x-frame|x-content|referrer|strict-transport|permissions|content-security"
```

**Expected output (all 6 headers present):**

```
X-Frame-Options: DENY
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=63072000; includeSubDomains
Permissions-Policy: camera=(), microphone=(), geolocation=(), browsing-topics=()
Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' 'unsafe-inline'; ...
```

- [x] All 6 security headers present in response

---

#### 6. Verify CSP compatibility (report-only mode)

CSP is deployed as `Content-Security-Policy-Report-Only` to avoid breaking the UI. You must validate it before switching to enforcing mode.

1. Start dev server: `pnpm dev`
2. Open Chrome/Firefox DevTools -> Console tab
3. Navigate through these flows and check for **CSP violation** warnings:
   - [x] Login page loads without CSP violations
   - [x] Dashboard loads (images from Supabase storage render correctly)
   - [x] Booking page loads (form works, Supabase realtime connects)
   - [x] Payment flow (Stripe redirect works — Stripe is server-side only, no CSP needed)
   - [x] Profile page with uploaded documents/images

**If CSP violations appear:** Note the blocked resource and add it to the CSP in `next.config.ts`. Common additions:

- Third-party scripts: add domain to `script-src`
- External images: add domain to `img-src`
- External API calls: add domain to `connect-src`

**Once all flows pass without violations:** Change the header key in `next.config.ts`:

```typescript
// FROM:
key: 'Content-Security-Policy-Report-Only',
// TO:
key: 'Content-Security-Policy',
```

- [x] All pages load without CSP violations in DevTools console (dev-only `eval()` warnings from React/Turbopack are expected and not present in production)
- [x] CSP switched to enforcing mode (`Content-Security-Policy` in `next.config.ts`, with `'unsafe-eval'` only in dev mode)

---

#### 7. Verify test endpoints are removed

```bash
# These should all return 404:
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/test-email
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000/api/test-documents

# This file should not exist:
ls test-cronjob-manual.sh 2>/dev/null && echo "STILL EXISTS" || echo "DELETED"
```

**Expected:** Both return `404`. File does not exist.

- [x] `/api/test-email` returns 404
- [x] `/api/test-documents` returns 404
- [x] `test-cronjob-manual.sh` does not exist

---

#### 8. Verify rate limiting

```bash
# Hit forgot-password 6 times rapidly (limit is 5 per 15 min):
for i in $(seq 1 6); do
  echo "Request $i: $(curl -s -o /dev/null -w '%{http_code}' -X POST http://localhost:3000/api/auth/forgot-password -H 'Content-Type: application/json' -d '{"email":"test@test.com"}')"
done
```

**Expected:** Requests 1-5 return `200` or `400` (normal responses). Request 6 returns `429`.

```bash
# Verify the 429 response body:
curl -s -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com"}' | jq .

# Expected: { "error": "Too many requests, please try again later" }
```

- [x] 6th rapid request returns 429
- [x] 429 response body contains generic message

---

#### 9. Run Gitleaks locally

```bash
# Install gitleaks if not already installed:
# macOS: brew install gitleaks
# Linux: https://github.com/gitleaks/gitleaks/releases

# Scan the repo:
gitleaks detect --source . -c .gitleaks.toml --verbose
```

**Expected:** `No leaks found` or only false positives for placeholder values in `.env.example`.

- [x] Gitleaks reports no real secret leaks

---

#### 10. Deploy edge functions

After merging and confirming ADMIN_SECRET is set in Supabase:

```bash
supabase functions deploy cron-reminders
supabase functions deploy cron-payment-reminders
supabase functions deploy organizer-payment-create
supabase functions deploy webhook-stripe
```

**Verify deployment:**

```bash
supabase functions list
```

All 4 functions should show `Active` status.

- [x] All 4 edge functions deployed successfully

---

#### 11. End-to-end smoke test (production)

After deploying, verify core flows still work:

- [ ] Login with existing account
- [ ] Navigate to dashboard — data loads, images render
- [ ] Create a new booking — form submits, confirmation email received
- [ ] Process a payment (use Stripe test mode) — receipt email received
- [ ] Check cron jobs execute (check Supabase function logs for next scheduled run)

---

#### Summary

| Check            | Command / Action                           | Pass Criteria                |
| ---------------- | ------------------------------------------ | ---------------------------- |
| Env vars         | Vercel dashboard + `supabase secrets list` | ADMIN_SECRET present in both |
| Build            | `pnpm build`                               | No new errors                |
| Secrets removed  | `grep -r "internal-secret-key..."`         | 0 matches                    |
| Error leakage    | `grep -rn "details.*error"` + manual curl  | 0 response leaks             |
| Security headers | `curl -sI localhost:3000`                  | 6 headers present            |
| CSP              | Browser DevTools console                   | 0 violations                 |
| Test endpoints   | `curl` to /api/test-\*                     | 404 responses                |
| Rate limiting    | 6 rapid requests                           | 6th returns 429              |
| Gitleaks         | `gitleaks detect`                          | No leaks found               |
| Edge functions   | `supabase functions deploy`                | All Active                   |
| Smoke test       | Manual walkthrough                         | All flows work               |

### Known Limitations

1. **Rate limiting is in-memory** — resets on Vercel cold start. Adequate for current traffic; consider Upstash Redis if scaling.
2. **CSP is report-only** — not enforcing yet. Must validate before switching to enforcing mode.
3. **Pre-existing build error** — `BookingContentWrapper.tsx:41` has a TypeScript error (`activeTab` prop mismatch on `TabNavigation`). This exists on `main` and is unrelated to Phase 1.
4. **Console.log cleanup deferred** — 1,888 statements across 152 files. Deferred to Phase 3 (ESLint `no-console: warn` in Phase 2 will flag these).

### New Files Created

| File                             | Purpose                                                                        |
| -------------------------------- | ------------------------------------------------------------------------------ |
| `lib/api-error.ts`               | Centralized error helper — logs server-side, returns generic message to client |
| `lib/rate-limit.ts`              | In-memory rate limiter using Map with auto-reset windows                       |
| `.env.example`                   | Documents all required/optional environment variables                          |
| `.gitleaks.toml`                 | Gitleaks configuration with allowlisted placeholders                           |
| `.github/workflows/gitleaks.yml` | CI workflow for secret scanning on push/PR                                     |
| `docs/phase-1-security-plan.md`  | This document                                                                  |

### Files Deleted

| File                              | Reason                                               |
| --------------------------------- | ---------------------------------------------------- |
| `app/api/test-email/route.ts`     | Unauthenticated test endpoint that sends real emails |
| `app/api/test-documents/route.ts` | Unauthenticated test endpoint                        |
| `test-cronjob-manual.sh`          | Shell script with hardcoded CRON_SECRET default      |
