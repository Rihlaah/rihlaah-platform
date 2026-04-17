# Phase 5E — Service Layer + Per-File Refactoring: Plan

> **Status:** IN PROGRESS
> **Date:** 2026-04-04
> **Last updated:** 2026-04-07
> **Team size:** 4-6 people (parallelized)
> **Estimated PRs:** ~54

---

## Progress Tracker (updated 2026-04-07)

### Open PRs (all pending review/merge into `develop`)

| PR # | ID   | Title                                        | Person |
| ---- | ---- | -------------------------------------------- | ------ |
| #46  | D1   | Extract discount validation service          | 3      |
| #47  | A1   | Extract flight service                       | 1      |
| #48  | A2   | Extract room assignment service              | 1      |
| #49  | D2   | Extract guide creation service               | 3      |
| #50  | D3   | Extract invoice service                      | 3      |
| #51  | B1   | Move non-ui components to src                | 2      |
| #52  | D4   | Split updateInvoiceStatus into focused funcs | 3      |
| #53  | A3   | Split authUtils into focused modules         | 1      |
| #54  | A4   | Split template utils into focused modules    | 1      |
| #55  | D5   | Extract booking email services               | 3      |
| #56  | D6   | Extract pilgrim services                     | 3      |
| #57  | D7   | Move organizer discount-codes to src         | 3      |
| #58  | D8   | Move app/actions analytics to src            | 3      |
| #59  | E1-1 | Extract booking creation service             | 3      |
| #60  | B2   | Split MobileBookingView into sub-components  | 2      |
| #61  | E1-2 | Extract checkout service                     | 3      |
| #64  | E1-5 | Extract internal route services              | 3      |
| #67  | E2-1 | Extract auth API routes into services        | 3      |
| #68  | E2-2 | Extract admin API routes into services       | 3      |
| #71  | F1-1 | Move admin abonnementen pages to src         | 4      |
| #72  | F1-2 | Move admin finance page to src               | 4      |
| #73  | F1-3 | Move admin gebruikers pages to src           | 4      |
| #74  | F1-4 | Move admin organisaties pages to src         | 4      |
| #75  | F1-5 | Move admin statistieken page to src          | 4      |
| #76  | F2-1 | Move organisator root page to src            | 4      |
| #77  | F2-2 | Move organisator begeleiders pages to src    | 4      |
| #78  | F2-6 | Move organisator remaining pages to src      | 4      |
| #79  | F2-3 | Move organisator boekingen pages to src      | 4      |
| #80  | F2-4 | Move organisator pelgrims pages to src       | 4      |
| #81  | F2-5 | Move organisator reizen pages to src         | 4      |

### Stream completion status

| Stream               | PRs | Done                                               | Remaining    | Owner          |
| -------------------- | --- | -------------------------------------------------- | ------------ | -------------- |
| Phase 0: Setup       | 4   | 0A, 0B, 0C, 0D                                     | —            | 1              |
| Stream A: lib/utils  | 4   | A1, A2, A3, A4 (all open)                          | —            | 1              |
| Stream B: Components | 3   | B1 (#51), B2 (#60), B3 (#63)                       | —            | 2              |
| Stream C: Pages      | 7   | C1 (#65, open)                                     | C2-C7        | 2              |
| Stream D: Actions    | 8   | D1-D8 (all open)                                   | —            | 3              |
| Stream E1: Booking   | 5   | E1-1, E1-2, E1-5 (open)                            | E1-3, E1-4   | 1 (3 overflow) |
| Stream E2: Other API | 7   | E2-1 (#67), E2-2 (#68)                             | E2-3 to E2-7 | 3              |
| Stream F: Dashboard  | 11  | F1-1 to F1-5, F2-1 to F2-6 (all PRs open, #71-#81) | —            | 4              |
| Phase 2: Finalize    | 3   | —                                                  | Z1, Z2, Z3   | 1              |

### Person 3 — completed work (13 PRs)

- **Stream D (D1-D8):** All 8 PRs created (#46, #49-#58)
- **Stream E1 overflow:** E1-1 (#59), E1-2 (#61), E1-5 (#64)
- **Stream E2:** E2-1 (#67, auth routes 610→62 lines), E2-2 (#68, admin routes 880→59 lines)
- All PRs pass `type-check` + `build` + `lint` + `format`

### What's next (for Person 3)

Currently working on **Stream E2**:

1. **E2-3** (cron routes, 1426 lines) — in progress
2. **E2-4** (pilgrim routes, 3 routes) — pending
3. **E2-5** (trip routes, 7 routes, largest) — pending
4. **E2-6** (upload routes, 12 routes) — pending
5. **E2-7** (remaining API routes) — pending

### Notes

- E1-3 (drafts) and E1-4 (process-completion) are assigned to Person 1
- All PR descriptions include CLI verification with exact commands and checkboxes
- Pre-existing lint/format issues in ~130 unstaged files (not related to our changes)
- E2-1 created shared `auth-user-service.ts` with paginated `findUserByEmail()`
- E2-2 created shared `admin-auth-guard.ts` with `requireAdminAuth()` — eliminates duplicated bearer token + admin role check

---

## Context

Phases 5A-5D are complete: `src/` skeleton created, Supabase centralized, database split into 11 repositories, email split into 11 modules. The `src/lib/services/` directory has 17 empty placeholder directories ready for service extraction.

**Goal:** Move all remaining root-level code (`lib/`, `components/`, `utils/`, `app/`) into `src/`, extract business logic into services, enforce clean code rules (functions <=15 lines, no `console.log`, no `any`, no inline Supabase clients, max 3 params).

**Strategy:** ~54 PRs organized into Setup (sequential) -> Parallel Streams (6 people max) -> Finalization.

---

## Phase 0: Setup (Sequential, 1 person, 4 PRs)

Must complete before any parallel work begins.

### PR 0A — Prerequisites: env vars + public assets

- **Branch:** `refactor/5e-prerequisites-env-public`
- **Changes:**
  - Rename `NEXT_PUBLIC_AMADEUS_CLIENT_ID` -> `AMADEUS_CLIENT_ID` in `lib/flight-api.ts`
  - Rename `NEXT_PUBLIC_AMADEUS_CLIENT_SECRET` -> `AMADEUS_CLIENT_SECRET`
  - Verify/remove `NEXT_APP_CRON_SECRET` if redundant with `CRON_SECRET`
  - Move `public/*.png` and `public/*.xlsx` into `public/icons/`, `illustrations/`, `logos/`, `travel/`, `templates/`
  - Update all `next/image` `src` paths
- **Verify:** `pnpm build`, `pnpm format:check`, `pnpm type-check`

### PR 0B — Remove tsconfig fallback path

- **Branch:** `refactor/5e-tsconfig-strict-paths`
- **Changes:**
  - `tsconfig.json`: change `"@/*": ["./src/*", "./*"]` to `"@/*": ["./src/*"]`
  - Fix any imports that break (should be minimal since 5A-5D moved core files)
- **Verify:** `pnpm build`, `pnpm lint`, `pnpm format:check`, `pnpm type-check`

### PR 0C — Extract branding service (shared dependency)

- **Branch:** `refactor/5e-extract-branding-service`
- **Why first:** 8+ files depend on branding across actions and API routes
- **Changes:**
  - Create `src/lib/services/branding/branding-service.ts`:
    - `fetchOrganizationRecord(orgId)` -- 8 lines
    - `fetchBrandingSettings(orgId)` -- 8 lines
    - `mergeBrandingWithDefaults(org, settings)` -- 8 lines
    - `getOrganizationBranding(orgId)` -- <=12 lines orchestrator
  - Update `lib/actions/branding.ts` to delegate to service (thin wrapper)
  - Replace inline `createClient()` with `getSupabaseAdmin()`
  - Remove `console.log`, keep `console.error` in catch only
  - Fix `error: any` -> `error: unknown`
- **Verify:** `pnpm lint`, `pnpm build`, `pnpm format:check`, `pnpm type-check`, `pnpm check:folders`, `pnpm check:structure`

### PR 0D — Split lib/types.ts into domain files (parallel with 0C)

- **Branch:** `refactor/5e-split-types`
- **Why first:** 50+ files import from `@/lib/types`
- **Changes:**
  - Create domain files in `src/lib/types/`:
    - `organization.types.ts`, `user.types.ts`, `trip.types.ts`, `pilgrim.types.ts`, `booking.types.ts`, `subscription.types.ts`
  - Create `src/lib/types/index.ts` barrel re-exporting all
  - Leave shim at `lib/types.ts` re-exporting from `@/lib/types` (gradual migration)
- **Verify:** `pnpm build`, `pnpm lint`, `pnpm format:check`, `pnpm type-check`, `pnpm check:folders` (scoped to `src/lib/types/`), `pnpm check:structure`

---

## Phase 1: Parallel Streams (6 streams, 4-6 people)

### Stream A: lib/ files + utils/ (1 person)

| PR  | Branch                                | Title                                | Key Files                                                                         | Depends On |
| --- | ------------------------------------- | ------------------------------------ | --------------------------------------------------------------------------------- | ---------- |
| A1  | `refactor/5e-flight-service`          | Extract flight service               | `lib/flight-api.ts` -> `src/lib/services/flight/` (2 files)                       | Phase 0    |
| A2  | `refactor/5e-room-assignment-service` | Extract room assignment service      | `lib/automaticRoomAssignment.ts` -> `src/lib/services/room-assignment/` (3 files) | Phase 0    |
| A3  | `refactor/5e-split-auth-utils`        | Split authUtils into focused modules | `lib/authUtils.ts` -> `src/lib/auth/user-data.ts`, `session.ts`, `role-router.ts` | Phase 0    |
| A4  | `refactor/5e-split-template-utils`    | Split template utils                 | `utils/template.utils.ts` -> `src/lib/utils/date-utils.ts`, `template-utils.ts`   | Phase 0    |

### Stream B: Components (1 person)

| PR  | Branch                             | Title                                                  | Key Files                                                                          | Depends On |
| --- | ---------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- | ---------- |
| B1  | `refactor/5e-components-non-ui`    | Move non-ui components                                 | `components/booking/`, `pilgrim/`, `public/`, root components -> `src/components/` | Phase 0    |
| B2  | `refactor/5e-split-mobile-booking` | Split MobileBookingView (2321 lines) into 8 components | -> `src/components/booking/mobile/`                                                | B1         |
| B3  | `refactor/5e-components-ui`        | Move 33 ui components                                  | `components/ui/*` -> `src/components/ui/`                                          | Phase 0    |

### Stream C: Auth + Public + Misc Pages (1 person)

| PR  | Branch                            | Title                                             | Key Files                                                | Depends On |
| --- | --------------------------------- | ------------------------------------------------- | -------------------------------------------------------- | ---------- |
| C1  | `refactor/5e-app-auth-pages`      | Move (auth) pages                                 | `app/(auth)/login,signup,forgot-password,reset-password` | Phase 0    |
| C2  | `refactor/5e-public-book`         | Move public book pages                            | `app/(public)/book/[orgSlug]/[tripSlug]/`                | Phase 0    |
| C3  | `refactor/5e-public-booking`      | Move public booking result pages                  | `app/(public)/booking/cancel,success`                    | Phase 0    |
| C4  | `refactor/5e-public-pay`          | Move public pay page                              | `app/(public)/pay/[id]/`                                 | Phase 0    |
| C5  | `refactor/5e-app-auth-callback`   | Move auth callback                                | `app/auth/callback/`                                     | Phase 0    |
| C6  | `refactor/5e-app-booking-profile` | Move booking complete-profile                     | `app/booking/complete-profile/`                          | Phase 0    |
| C7  | `refactor/5e-misc-pages`          | Move debug-user, test-amadeus, dashboard/page.tsx | Remaining app/ root pages                                | Phase 0    |

### Stream D: Actions (1 person)

| PR  | Branch                              | Title                               | Key Files                                                                    | Depends On |
| --- | ----------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------- | ---------- |
| D1  | `refactor/5e-discount-service`      | Extract discount validation service | `lib/actions/validate-discount.ts` -> `src/lib/services/discount/` (5 files) | 0C         |
| D2  | `refactor/5e-guide-service`         | Extract guide service               | `lib/actions/guides.ts` -> `src/lib/services/guide/` (4 files)               | 0C         |
| D3  | `refactor/5e-invoice-service`       | Extract invoice service             | `lib/actions/invoice.ts` -> `src/lib/services/invoice/` (2 files)            | 0C         |
| D4  | `refactor/5e-finance-action`        | Refactor finance action             | `lib/actions/finance.ts` -> split into 3 functions                           | 0C         |
| D5  | `refactor/5e-booking-action`        | Refactor booking action             | `lib/actions/booking.ts` -> thin wrapper                                     | 0C         |
| D6  | `refactor/5e-pilgrims-action`       | Refactor pilgrims action            | `lib/actions/pilgrims.ts` -> split helpers                                   | 0C         |
| D7  | `refactor/5e-discount-codes-action` | Move organizer discount-codes       | `lib/actions/organizer/discount-codes.ts`                                    | D1         |
| D8  | `refactor/5e-app-actions`           | Move app/actions                    | `app/actions/analytics.ts`                                                   | Phase 0    |

### Stream E: API Routes (1-2 people)

**Sub-stream E1 -- Booking + Internal APIs:**

| PR   | Branch                               | Title                            | Lines              | Depends On |
| ---- | ------------------------------------ | -------------------------------- | ------------------ | ---------- |
| E1-1 | `refactor/5e-api-booking-create`     | Extract booking creation service | 481 -> ~25         | Phase 0    |
| E1-2 | `refactor/5e-api-booking-checkout`   | Extract checkout service         | 228 -> ~20         | Phase 0    |
| E1-3 | `refactor/5e-api-booking-drafts`     | Extract draft service            | 71+158 -> ~15 each | Phase 0    |
| E1-4 | `refactor/5e-api-booking-completion` | Extract 6 completion services    | 1029 -> ~25        | 0C         |
| E1-5 | `refactor/5e-api-internal`           | Move 4 internal routes           | 504+203+121+107    | 0C         |

**Sub-stream E2 -- Auth + Admin + Cron + Other APIs:**

| PR   | Branch                      | Title                          | Lines                                | Depends On |
| ---- | --------------------------- | ------------------------------ | ------------------------------------ | ---------- |
| E2-1 | `refactor/5e-api-auth`      | Extract auth user service      | 5 routes                             | 0C         |
| E2-2 | `refactor/5e-api-admin`     | Extract finance report service | 4 routes                             | Phase 0    |
| E2-3 | `refactor/5e-api-cron`      | Extract 6 alert services       | 1076+350                             | 0C         |
| E2-4 | `refactor/5e-api-pilgrims`  | Extract pilgrim services       | 3 routes                             | Phase 0    |
| E2-5 | `refactor/5e-api-trips`     | Extract trip services          | 7 routes (741+426 largest)           | Phase 0    |
| E2-6 | `refactor/5e-api-upload`    | Extract file upload service    | 12 routes                            | Phase 0    |
| E2-7 | `refactor/5e-api-remaining` | Move remaining API routes      | guides,flights,import,organizer,etc. | Phase 0    |

### Stream F: Dashboard Pages (1-2 people)

**Sub-stream F1 -- Admin Dashboard:**

| PR   | Branch                           | Title                    | Key Files                  |
| ---- | -------------------------------- | ------------------------ | -------------------------- |
| F1-1 | `refactor/5e-admin-page`         | Move admin root page     | `dashboard/admin/page.tsx` |
| F1-2 | `refactor/5e-admin-abonnementen` | Move subscriptions pages | 4 pages                    |
| F1-3 | `refactor/5e-admin-finance`      | Move finance page        | 1 page                     |
| F1-4 | `refactor/5e-admin-gebruikers`   | Move users pages         | 2 pages                    |
| F1-5 | `refactor/5e-admin-organisaties` | Move organizations pages | 4 pages                    |
| F1-6 | `refactor/5e-admin-statistieken` | Move statistics page     | 1 page                     |

**Sub-stream F2 -- Organisator Dashboard:**

| PR   | Branch                                | Title                          | Key Files                        |
| ---- | ------------------------------------- | ------------------------------ | -------------------------------- |
| F2-1 | `refactor/5e-organisator-page`        | Move organisator root page     | `dashboard/organisator/page.tsx` |
| F2-2 | `refactor/5e-organisator-begeleiders` | Move guides pages              | 3 pages                          |
| F2-3 | `refactor/5e-organisator-boekingen`   | Move bookings pages            | 8 pages                          |
| F2-4 | `refactor/5e-organisator-pelgrims`    | Move pilgrim pages             | 3 pages                          |
| F2-5 | `refactor/5e-organisator-reizen`      | Move trips pages               | 7 pages                          |
| F2-6 | `refactor/5e-organisator-remaining`   | Move feedback, meldingen, etc. | 6 pages                          |

All Stream F PRs depend only on Phase 0 completion.

---

## Phase 2: Finalization (Sequential, 1 person, 3 PRs)

| PR  | Branch                          | Title                             | Changes                                                                     |
| --- | ------------------------------- | --------------------------------- | --------------------------------------------------------------------------- |
| Z1  | `refactor/5e-cleanup-root`      | Remove empty legacy directories   | Delete `lib/`, `components/`, `utils/` shims and empty dirs                 |
| Z2  | `refactor/5e-enforce-structure` | Promote structure checks to error | ESLint warn->error, `--strict` folder checks, remove CI `continue-on-error` |
| Z3  | `refactor/5e-update-docs`       | Update docs for post-5E structure | Update CLAUDE.md, mark 5E complete in phase-5-refactor.md                   |

---

## Team Assignment (4-6 people)

| Person                  | Primary Stream                                         | Then Pick Up             |
| ----------------------- | ------------------------------------------------------ | ------------------------ |
| **Person 1**            | Phase 0 setup (4 PRs) -> Stream A (lib/utils, 4 PRs)   | Stream E overflow        |
| **Person 2**            | Stream B (components, 3 PRs) + Stream C (pages, 7 PRs) | Misc pages               |
| **Person 3**            | Stream D (actions, 8 PRs)                              | Stream E1 (booking APIs) |
| **Person 4**            | Stream F (dashboard, 12 PRs)                           | Stream E2 (other APIs)   |
| **Person 5** (optional) | Stream E1 (booking APIs, 5 PRs)                        | Help D or F              |
| **Person 6** (optional) | Stream E2 (other APIs, 7 PRs)                          | Help D or F              |

**After all streams done:** Person 1 handles Phase 2 finalization.

---

## Per-PR Verification Checklist

Every PR must pass:

1. `pnpm lint` -- zero warnings
2. `pnpm build` -- clean build
3. `pnpm format:check` -- all files formatted
4. `pnpm type-check` -- zero type errors
5. `pnpm check:folders` -- folder limits respected
6. `pnpm check:structure` -- structure rules pass
7. No `console.log` in changed files (only `console.error` in catch)
8. No `any` types in changed files
9. No inline `createClient()` (use `getSupabaseAdmin()`)
10. All functions <= 15 lines
11. Max 3 function parameters
12. kebab-case file names (in `src/lib/`), PascalCase (in `src/components/`)

---

## Critical Files (highest complexity)

| File                                                  | Lines | Service Extraction       |
| ----------------------------------------------------- | ----- | ------------------------ |
| `app/api/booking/process-completion/route.ts`         | 1029  | 6 services               |
| `app/api/cron/daily-checks/route.ts`                  | 1076  | 6 alert services         |
| `components/booking/MobileBookingView.tsx`            | 2321  | 8 sub-components         |
| `app/api/internal/send-booking-confirmation/route.ts` | 504   | 4 services               |
| `app/api/booking/create/route.ts`                     | 481   | booking-creation-service |
| `lib/automaticRoomAssignment.ts`                      | 500+  | 3 files                  |
| `lib/actions/guides.ts`                               | 341   | 4 files                  |
| `lib/actions/validate-discount.ts`                    | 201   | 5 files                  |

---

## Dependency Graph

```
Phase 0:  0A -> 0B -> [0C, 0D] (parallel)
                         |
          ______________/|\_________________
         /      |       |       \      \    \
Phase 1: A(4)  B(3)   C(7)    D(8)  E(12) F(12)
         \      |       |       /      /    /
          \____\|/____\|/_____/______/____/
                         |
Phase 2:        Z1 -> Z2 -> Z3
```

---

## Progress Tracker

> Last updated: 2026-04-07

### Person 2 — Stream B (Components) + Stream C (Auth + Public Pages)

#### Stream B: Components — COMPLETED

| PR  | Branch                             | GitHub PR | Status    | Notes                                                                                            |
| --- | ---------------------------------- | --------- | --------- | ------------------------------------------------------------------------------------------------ |
| B1  | `refactor/5e-components-non-ui`    | PR #61    | ✅ Merged | Moved `booking/`, `pilgrim/`, `public/`, root components to `src/components/`                    |
| B2  | `refactor/5e-split-mobile-booking` | PR #62    | ✅ Merged | Split MobileBookingView (2321 lines) into 8 sub-components in `src/components/booking/mobile/`   |
| B3  | `refactor/5e-move-ui-components`   | PR #63    | ✅ Merged | Moved 30 ui components to `src/components/ui/`, fixed `any` types, `error: unknown`, unused vars |

#### Stream C: Auth + Public + Misc Pages — IN PROGRESS

| PR  | Branch                            | GitHub PR | Status         | Notes                                                                                                                                                                                                                        |
| --- | --------------------------------- | --------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `refactor/5e-move-auth-pages`     | PR #65    | 🟡 Open        | Extracted 4 auth pages (`login`, `signup`, `forgot-password`, `reset-password`) to `src/app/(auth)/`. Major refactoring of LoginPage (helper extraction, typed interfaces) and ResetPasswordPage (sub-component extraction). |
| C2  | `refactor/5e-public-book`         | —         | ⬜ Not started | Move `app/(public)/book/[orgSlug]/[tripSlug]/` (8 files: page, BookingContent, BookingContentWrapper, BookingSummary, ExtrasSection, PersonsSection, RoomSelectionSection, TabNavigation)                                    |
| C3  | `refactor/5e-public-booking`      | —         | ⬜ Not started | Move `app/(public)/booking/cancel/page.tsx`, `success/page.tsx`, `success/BookingSuccessTracker.tsx`                                                                                                                         |
| C4  | `refactor/5e-public-pay`          | —         | ⬜ Not started | Move `app/(public)/pay/[id]/` (page, CloseButton, PaymentClient)                                                                                                                                                             |
| C5  | `refactor/5e-app-auth-callback`   | —         | ⬜ Not started | Move `app/auth/callback/route.ts`                                                                                                                                                                                            |
| C6  | `refactor/5e-app-booking-profile` | —         | ⬜ Not started | Move `app/booking/complete-profile/` (page, CompleteProfileForm)                                                                                                                                                             |
| C7  | `refactor/5e-misc-pages`          | —         | ⬜ Not started | Move debug-user, test-amadeus, dashboard/page.tsx                                                                                                                                                                            |

#### Person 2 Resume Instructions

1. **Branch base:** All C-stream PRs chain from `refactor/5e-move-ui-components` (PR #63, B3)
2. **PR C1** is open (PR #65) — review/merge, then rebase C2+ onto it or base C2 on the same base
3. **Next PR to work on:** C2 — Move public book pages
4. **Pattern:** Keep `page.tsx` in `app/` as thin re-export shim, extract component to `src/app/`
5. **5E rules:** No `any`, no `console.log`, functions ≤15 lines, max 3 params, `error: unknown` with `instanceof Error`
6. **PR naming:** `refactor: Phase-5E PR CX - <description>`
7. **PR description format:** Summary bullets + CLI verification (checkboxes with exact scoped commands) + Frontend UI verification (checkboxes)

---

### Person 4 — Stream F (Dashboard Pages)

**Working copy:** `rihlaah-platform_copy_3`
**Branch:** `refactor/5e-admin-abonnementen`
**Base commit:** `72aef89` (Merge PR #39, refactor/5e-tsconfig-strict-paths)

#### Sub-stream F1: Admin Dashboard — COMPLETED

All admin pages committed on branch. Each commit: copy to `src/`, apply 5E fixes, delete original from `app/`.

| PR   | Commit                | Status  | Notes                                                                                       |
| ---- | --------------------- | ------- | ------------------------------------------------------------------------------------------- |
| F1-1 | `0c63cb1`             | ✅ Done | Move admin root page                                                                        |
| F1-2 | `5a3a69c`             | ✅ Done | Move admin abonnementen pages (4 pages)                                                     |
| F1-3 | `739bf39`             | ✅ Done | Move admin finance page                                                                     |
| F1-4 | `693e9e3`             | ✅ Done | Move admin gebruikers pages (2 pages)                                                       |
| F1-5 | `33f1e28` + `59c1d8b` | ✅ Done | Move admin organisaties pages (4 pages, 2 commits)                                          |
| F1-6 | `a80c701`             | ✅ Done | Move admin statistieken — extracted 5+ sub-components, chart components, date range helpers |

#### Sub-stream F2: Organisator Dashboard — IN PROGRESS

| PR   | Commit    | Status              | Notes                                                                                                                                                                                                                   |
| ---- | --------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F2-1 | `513334f` | ✅ Done             | Move organisator root page — extracted 10+ sub-components, removed unused state/handlers                                                                                                                                |
| F2-2 | —         | 🟢 Ready to commit  | 3 begeleiders pages. All pass lint clean. Originals not yet deleted.                                                                                                                                                    |
| F2-3 | —         | 🟡 Partially ready  | 8 boekingen pages. 3 pass clean (`analytics`, `[id]`, `instellingen`). 4 still need complexity fixes (invoice 27, kortingscodes 11, statistieken 13, overzicht import-sort).                                            |
| F2-4 | —         | 🟡 Partially ready  | 3 pelgrims pages. `page.tsx` + `nieuw/page.tsx` pass (warnings only). `[id]/page.tsx` still has complexity 37 + 3 unused-var errors. Agent hit rate limit.                                                              |
| F2-5 | —         | 🔴 Needs major work | 6 reizen pages. Agents hit rate limits. `[id]/page.tsx` reduced from 422 to ~95 warnings but still has many `any` + complexity issues. `nieuw` still complexity 58. Other 4 pages have id-length + complexity warnings. |
| F2-6 | —         | 🟢 Ready to commit  | 5 remaining pages. All pass lint after agent fixes (feedback, meldingen, mijn-organisatie, organisatoren).                                                                                                              |

#### File-level lint status (`src/app/dashboard/organisator/`)

**Pass lint (ready):**

- `begeleiders/page.tsx` ✅
- `begeleiders/nieuw/page.tsx` ✅
- `begeleiders/[guideId]/page.tsx` ✅
- `boekingen/analytics/page.tsx` ✅
- `boekingen/[id]/page.tsx` ✅
- `boekingen/instellingen/page.tsx` ✅
- `pelgrims/page.tsx` ✅

**Warnings only (no errors — can commit but should fix):**

- `pelgrims/nieuw/page.tsx` — `<img>` warnings only
- `reizen/page.tsx` — warnings only (id-length, img)
- `reizen/[id]/groepen/[groupId]/page.tsx` — complexity 11, id-length warnings
- `reizen/[id]/kamerindeling/[accommodationId]/page.tsx` — complexity 14, id-length warnings
- `reizen/[id]/kamerindeling/[accommodationId]/bewerken/page.tsx` — id-length, img warnings

**Still have errors or high complexity (must fix):**

- `boekingen/[id]/invoice/page.tsx` — complexity 27
- `boekingen/kortingscodes/page.tsx` — complexity 11
- `boekingen/overzicht/page.tsx` — import sort error (autofix with `--fix`)
- `boekingen/statistieken/page.tsx` — complexity 13
- `pelgrims/[id]/page.tsx` — 3 unused-var errors + complexity 37 (agent hit rate limit mid-refactor, has unused extracted components)
- `reizen/[id]/page.tsx` — **95 warnings** (reduced from 422): many `any` types + complexity issues remain (agent hit rate limit)
- `reizen/nieuw/page.tsx` — complexity 58, many complexity warnings (agent hit rate limit)
- ~~`feedback/page.tsx`~~ ✅ fixed (was complexity 12)
- ~~`feedback/[id]/page.tsx`~~ ✅ fixed (was complexity 11, 13)
- ~~`meldingen/page.tsx`~~ ✅ fixed (was complexity 12)
- ~~`mijn-organisatie/page.tsx`~~ ✅ fixed (was complexity 76, nested ternary, import sort)
- ~~`organisatoren/[organisatorId]/page.tsx`~~ ✅ fixed

#### Person 4 Resume Instructions

1. **Working copy:** `rihlaah-platform_copy_3`, branch `refactor/5e-admin-abonnementen`
2. **Immediate next step:** Commit PR F2-2 (begeleiders) — all 3 files pass lint. Delete originals from `app/dashboard/organisator/begeleiders/`, stage src files, commit.
3. **Then fix remaining lint issues** in F2-3 through F2-6 files (see file-level status above). Pattern for each file:
   - Fix 5E violations: extract sub-components for complexity, replace `any` with interfaces, remove `console.log`, wrap in `useCallback`, fix nested ternaries
   - Run `npx eslint <file>` to verify (0 errors)
   - Run `npx prettier --check <file>` to verify
   - Delete original from `app/dashboard/organisator/`
   - Commit per PR group
4. **Hardest files** (agents hit rate limits mid-refactor, need manual completion):
   - `reizen/[id]/page.tsx` — 6893 lines, 95 warnings remaining (was 422). Still needs: `any` type replacement, complexity reduction via sub-component extraction
   - `reizen/nieuw/page.tsx` — 2102 lines, complexity 58. Still needs: sub-component extraction, `any` replacement
   - `pelgrims/[id]/page.tsx` — complexity 37, has 3 unused-var errors from partially-extracted components (`DocumentenSection`, `KlantcontactSection`). Either use them or prefix with `_`
5. **After all F2 PRs committed:** Update all PR names/descriptions per format: `refactor: Phase-5E PR XX - <description>` with checkboxed CLI/UI verification sections
6. **5E rules:** No `any`, no `console.log` (only `console.error` in catch), functions ≤15 lines, max 3 params, no inline `createClient()`, `error: unknown` with `instanceof Error`
7. **PR description format:** Summary bullets + CLI verification (file-specific: `npx eslint <file>`, `npx prettier --check <file>`, `pnpm check:folders | grep <path>`, `pnpm check:structure | grep <path>`) + Frontend UI verification checkboxes
8. **After Stream F:** Pick up Stream E2 (Other APIs, 7 PRs)
