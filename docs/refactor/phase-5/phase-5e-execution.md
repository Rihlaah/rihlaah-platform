# Phase 5E — Execution Guide

> **Target:** 4-6 developers working in parallel
> **PRs:** ~54 total
> **Rule:** No behavior changes. Pure refactoring.

---

## Table of Contents

1. [Before You Start](#before-you-start)
2. [5E Rules (Mandatory)](#5e-rules-mandatory)
3. [Service Extraction Pattern](#service-extraction-pattern)
4. [Phase 0: Setup](#phase-0-setup)
5. [Stream A: lib/ + utils/](#stream-a-lib--utils)
6. [Stream B: Components](#stream-b-components)
7. [Stream C: Auth + Public Pages](#stream-c-auth--public-pages)
8. [Stream D: Actions](#stream-d-actions)
9. [Stream E: API Routes](#stream-e-api-routes)
10. [Stream F: Dashboard Pages](#stream-f-dashboard-pages)
11. [Phase 2: Finalization](#phase-2-finalization)
12. [Troubleshooting](#troubleshooting)

---

## Before You Start

### Prerequisites completed (5A-5D)

- `src/` skeleton with all target directories created
- `src/lib/supabase/` -- centralized Supabase clients (admin, browser, server)
- `src/lib/repositories/` -- 11 domain data access layers
- `src/lib/email/` -- 11 focused email modules
- `src/lib/validations/` -- Zod schemas for major domains
- `src/lib/helpers/` -- api-error, api-validation, rate-limit, role-utils, trip-utils, utils
- `src/lib/constants/` -- airports, branding, countries, medical-conditions, nationalities
- `src/lib/storage/` -- role-storage, organisation-storage

### Existing utilities to reuse (DO NOT recreate)

| Utility                         | Location                            | Purpose                              |
| ------------------------------- | ----------------------------------- | ------------------------------------ |
| `getSupabaseAdmin()`            | `src/lib/supabase/admin.ts`         | Singleton service-role client        |
| `createSupabaseServerClient()`  | `src/lib/supabase/server.ts`        | Per-request server client            |
| `createSupabaseBrowserClient()` | `src/lib/supabase/browser.ts`       | Browser client                       |
| `validateBody()`                | `src/lib/helpers/api-validation.ts` | Zod schema validation for API routes |
| `apiError()`                    | `src/lib/helpers/api-error.ts`      | Standardized API error responses     |
| `API_ERRORS`                    | `src/lib/helpers/api-error.ts`      | Error message constants              |
| `rateLimit()`                   | `src/lib/helpers/rate-limit.ts`     | Token bucket rate limiting           |
| `hasRole()` / `hasAnyRole()`    | `src/lib/helpers/role-utils.ts`     | Role-based authorization             |
| `normalizeColor()`              | `src/lib/constants/branding.ts`     | Color normalization for branding     |
| `DEFAULT_BRANDING`              | `src/lib/constants/branding.ts`     | Fallback branding values             |

### Branch naming

All branches use: `refactor/5e-<descriptive-name>`

### PR workflow

1. Branch from `develop`
2. Make changes
3. Run all verification checks (see checklist below)
4. Create PR to `develop`
5. Get review + merge

---

## 5E Rules (Mandatory)

Every file you touch must comply with ALL of these:

### Code Rules

| Rule                       | Enforcement                                                          |
| -------------------------- | -------------------------------------------------------------------- |
| Functions <= 15 lines      | Manual review                                                        |
| No `console.log`           | `pnpm lint` (only `console.error` in catch blocks allowed)           |
| No `any` types             | `pnpm type-check`                                                    |
| No inline `createClient()` | Manual review (use `getSupabaseAdmin()` from `@/lib/supabase/admin`) |
| Max 3 function parameters  | Use object parameter if more needed                                  |
| kebab-case file names      | `pnpm check:structure` (in `src/lib/`)                               |
| PascalCase component files | `pnpm check:structure` (in `src/components/`)                        |
| English parameter names    | Manual review                                                        |

### Verification Commands (run before every PR)

```bash
pnpm lint            # Zero warnings, zero errors
pnpm build           # Clean Next.js build
pnpm format:check    # All files properly formatted
pnpm type-check      # Zero TypeScript errors
pnpm check:folders   # Folder limits respected
pnpm check:structure # Structure validation passes
```

If `format:check` fails, run `pnpm format` to auto-fix.

### What NOT to do

- Do NOT change behavior -- pure refactoring only
- Do NOT add new features or functionality
- Do NOT fix bugs (note them for later)
- Do NOT refactor files outside your PR scope
- Do NOT delete re-export shims until Phase 2

---

## Service Extraction Pattern

When extracting business logic from API routes or actions into services, follow this pattern:

### Before (API route with inline logic)

```typescript
// app/api/example/route.ts -- 200+ lines
export async function POST(req: Request) {
  const supabaseAdmin = createClient(url, key, options); // violation: inline client
  const body = await req.json();
  // ... 180 lines of business logic, validation, DB calls, etc.
  return NextResponse.json(result);
}
```

### After (thin route + service)

```typescript
// app/api/example/route.ts -- 15-25 lines
import { validateBody } from '@/lib/helpers/api-validation';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';
import { exampleSchema } from '@/lib/validations/example.schema';
import { ExampleService } from '@/lib/services/example/example-service';

export async function POST(req: Request): Promise<NextResponse> {
  const body = await req.json();
  const validation = validateBody(exampleSchema, body);
  if (!validation.success) return validation.response;

  try {
    const result = await ExampleService.execute(validation.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'example');
  }
}
```

```typescript
// src/lib/services/example/example-service.ts
import { getSupabaseAdmin } from '@/lib/supabase/admin';

async function validateInput(data: ExampleInput): Promise<void> {
  // <= 15 lines
}

async function executeBusinessLogic(data: ExampleInput): Promise<ExampleResult> {
  const supabase = getSupabaseAdmin();
  // <= 15 lines
}

export class ExampleService {
  static async execute(data: ExampleInput): Promise<ExampleResult> {
    await validateInput(data);
    return executeBusinessLogic(data);
    // <= 15 lines orchestrator
  }
}
```

### Key principles

1. **Route handler** = parse request + validate + call service + return response (15-25 lines)
2. **Service** = business logic, DB calls, orchestration (each function <= 15 lines)
3. **Use `getSupabaseAdmin()`** -- never create inline clients
4. **Use `validateBody()`** -- never manually parse/validate in routes
5. **Use `apiError()`** -- never manually construct error responses

---

## Phase 0: Setup

> **Assigned to:** Person 1 (sequential, must complete before others start)
> **PRs:** 0A -> 0B -> [0C + 0D in parallel]

### PR 0A -- Prerequisites: env vars + public assets

**Branch:** `refactor/5e-prerequisites-env-public`

**Step 1: Rename env vars in code**

File: `lib/flight-api.ts`

- Replace `process.env.NEXT_PUBLIC_AMADEUS_CLIENT_ID` with `process.env.AMADEUS_CLIENT_ID`
- Replace `process.env.NEXT_PUBLIC_AMADEUS_CLIENT_SECRET` with `process.env.AMADEUS_CLIENT_SECRET`

File: `app/test-amadeus-schedule/page.tsx`

- Check for any `NEXT_PUBLIC_AMADEUS_*` references, update them

**Step 2: Verify NEXT_APP_CRON_SECRET**

Search all cron route handlers for `NEXT_APP_CRON_SECRET`:

```bash
grep -r "NEXT_APP_CRON_SECRET" app/api/cron/
```

If unused, remove from `.env.example`. If used, verify it's not redundant with `CRON_SECRET`.

**Step 3: Move public assets**

```bash
# Icons
mv public/Arrow_icon.png public/icons/
mv public/Calendar_icon.png public/icons/
mv public/Copy_icon.png public/icons/
mv public/Edit_icon.png public/icons/
mv public/Guide_icon.png public/icons/
mv public/Location_icon.png public/icons/
mv public/Plus_icon.png public/icons/
mv public/Trash_icon.png public/icons/
mv public/ideal_icon.png public/icons/
mv public/mastercard_icon.png public/icons/
mv public/visa_icon.png public/icons/
mv public/bancontact_logo.png public/icons/
mv public/cc_icon_analytics.png public/icons/

# Illustrations
mv public/404-PageNotFound.png public/illustrations/
mv public/payment_failed_icon.png public/illustrations/
mv public/systemerror_icon.png public/illustrations/

# Logos
mv public/r-logo.png public/logos/

# Travel
mv public/bus.png public/travel/
mv public/trein.png public/travel/
mv public/umrah.png public/travel/
mv public/heenvlucht.png public/travel/
mv public/terugvlucht.png public/travel/
mv public/verblijf.png public/travel/

# Templates
mv public/pelgrims-import-template.xlsx public/templates/
```

**Step 4: Update all image paths**

Search and replace in all files:

```bash
grep -r "src=\"/" --include="*.tsx" --include="*.ts" app/ components/ src/
```

Update paths like `src="/Arrow_icon.png"` to `src="/icons/Arrow_icon.png"`.

**Commits:**

```
refactor: rename NEXT_PUBLIC_AMADEUS env vars to server-only
chore: move public assets into organized subfolders
refactor: update image paths for new public folder structure
```

---

### PR 0B -- Remove tsconfig fallback path

**Branch:** `refactor/5e-tsconfig-strict-paths`

**Step 1:** Edit `tsconfig.json`:

```diff
- "@/*": ["./src/*", "./*"]
+ "@/*": ["./src/*"]
```

**Step 2:** Run `pnpm build` and fix any broken imports. Files that still import from root paths (e.g., `@/lib/types`) will break if the file doesn't exist in `src/`. Create re-export shims as needed.

**Step 3:** Run `pnpm lint`, `pnpm format:check`, `pnpm type-check`.

**Commits:**

```
refactor: restrict @/ path alias to src/ only
fix: update imports broken by strict path alias
```

---

### PR 0C -- Extract branding service

**Branch:** `refactor/5e-extract-branding-service`

**Current file:** `lib/actions/branding.ts` (113 lines, inline `createClient`, `console.log`, `error: any`)

**Create:** `src/lib/services/branding/branding-service.ts`

```typescript
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';
import type { EmailBranding } from '@/emails/EmailLayout';

export interface BrandingResult {
  success: boolean;
  branding: EmailBranding;
  error?: string;
}

async function fetchOrganizationRecord(organizationId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organisaties')
    .select('id, bedrijfsnaam, email, telefoon')
    .eq('id', organizationId)
    .single();
  return { data, error };
}

async function fetchBrandingSettings(organizationId: string) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('organization_booking_settings')
    .select('branding_logo_url, branding_header_background_color, branding_button_color')
    .eq('organisatie_id', organizationId)
    .single();
  return { data, error };
}

function mergeBrandingWithDefaults(
  organisation: { bedrijfsnaam: string; email: string; telefoon: string } | null,
  settings: {
    branding_logo_url?: string;
    branding_header_background_color?: string;
    branding_button_color?: string;
  } | null,
): EmailBranding {
  return {
    logoUrl: settings?.branding_logo_url || '',
    headerBackgroundColor: normalizeColor(
      settings?.branding_header_background_color,
      DEFAULT_BRANDING.headerBackgroundColor,
    ),
    buttonColor: normalizeColor(settings?.branding_button_color, DEFAULT_BRANDING.buttonColor),
    companyName: organisation?.bedrijfsnaam || DEFAULT_BRANDING.companyName,
    companyEmail: organisation?.email || DEFAULT_BRANDING.companyEmail,
    companyPhone: organisation?.telefoon || '',
  };
}

export async function getOrganizationBranding(organizationId: string): Promise<BrandingResult> {
  try {
    const { data: organisation, error: orgError } = await fetchOrganizationRecord(organizationId);
    if (orgError || !organisation) {
      return { success: false, branding: DEFAULT_BRANDING, error: 'Organisatie niet gevonden' };
    }
    const { data: settings } = await fetchBrandingSettings(organizationId);
    const branding = mergeBrandingWithDefaults(organisation, settings);
    return { success: true, branding };
  } catch (error: unknown) {
    console.error('[branding] Unexpected error:', error);
    const message = error instanceof Error ? error.message : 'Er is een fout opgetreden';
    return { success: false, branding: DEFAULT_BRANDING, error: message };
  }
}
```

**Update:** `lib/actions/branding.ts` to delegate:

```typescript
'use server';

export { getOrganizationBranding } from '@/lib/services/branding/branding-service';
export type { BrandingResult } from '@/lib/services/branding/branding-service';
```

**Commits:**

```
refactor: extract branding service from actions
refactor: make branding action a thin re-export wrapper
```

---

### PR 0D -- Split lib/types.ts (can run parallel with 0C)

**Branch:** `refactor/5e-split-types`

**Current file:** `lib/types.ts` (623 lines, all types in one file)

**Step 1:** Read `lib/types.ts` and identify domain groups.

**Step 2:** Create domain files:

| File                                  | Types to include                                                                                               |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `src/lib/types/organization.types.ts` | `Organisatie`, `Organisator`, `OrganisatieSettings`, `OrganisatieFormData`, `OrganisatorFormData`              |
| `src/lib/types/user.types.ts`         | `User`, `UserWithOrganisatie`, `UserOrganisation`, `Guide`, `GuideFormData`                                    |
| `src/lib/types/trip.types.ts`         | `Trip`, `TripSettings`, `TripSchedule`, `TripActivity`, `Accommodation`, `Flight`, `RoomType`, `RoomTypeCount` |
| `src/lib/types/pilgrim.types.ts`      | `Pilgrim`, `PilgrimDocument`, `RoomAssignment`, `BookingPilgrim`                                               |
| `src/lib/types/booking.types.ts`      | `Booking`, `BookingExtra`, `BookingNote`, `BookingPayment`, `DiscountCode`                                     |
| `src/lib/types/subscription.types.ts` | `SubscriptionPlan`, `OrganizationSubscription`                                                                 |

**Step 3:** Create `src/lib/types/index.ts`:

```typescript
export * from './organization.types';
export * from './user.types';
export * from './trip.types';
export * from './pilgrim.types';
export * from './booking.types';
export * from './subscription.types';
```

**Step 4:** Update `lib/types.ts` to re-export:

```typescript
// Shim for backward compatibility -- will be removed in Phase 2
export * from '@/lib/types';
```

**Commits:**

```
refactor: split lib/types.ts into domain type files
refactor: add types/index.ts barrel for backward compatibility
refactor: make lib/types.ts a re-export shim
```

---

## Stream A: lib/ + utils/

> **Assigned to:** Person 1 (after Phase 0)
> **PRs:** A1, A2, A3, A4

### PR A1 -- Extract flight service

**Branch:** `refactor/5e-flight-service`
**Source:** `lib/flight-api.ts` (3 functions at 40-47 lines, repeated fetch logic, 6 console.errors)

**Create:**

`src/lib/services/flight/aviation-stack-client.ts`:

- `buildApiUrl(endpoint, params)` -- 5 lines
- `fetchAviationStack<T>(url)` -- 8 lines (fetch + throw on error)

`src/lib/services/flight/flight-api.ts`:

- `getFlightByNumber(number)` -- <=12 lines
- `searchFlightsByNumber(number)` -- <=12 lines
- `getLiveFlightData(number)` -- <=12 lines
- `getFlightWithFallback(number)` -- <=12 lines
- Uses `AMADEUS_CLIENT_ID` / `AMADEUS_CLIENT_SECRET` (renamed in PR 0A)

**Delete:** `lib/flight-api.ts` (or leave shim if consumers exist outside src/)

---

### PR A2 -- Extract room assignment service

**Branch:** `refactor/5e-room-assignment-service`
**Source:** `lib/automaticRoomAssignment.ts` (~500+ lines, browser client used server-side)

**Create:**

`src/lib/services/room-assignment/types.ts`:

- All interfaces: `PilgrimForAssignment`, `RoomDefinition`, `BookingGroup`, `AssignmentResult`

`src/lib/services/room-assignment/room-matcher.ts`:

- Pure matching logic functions, each <=15 lines, no side effects

`src/lib/services/room-assignment/room-assignment-service.ts`:

- Main service class using `getSupabaseAdmin()` (NOT browser client)
- Each method <=15 lines
- No `console.log`, no `console.time`

**Delete:** `lib/automaticRoomAssignment.ts`

---

### PR A3 -- Split authUtils

**Branch:** `refactor/5e-split-auth-utils`
**Source:** `lib/authUtils.ts` (4 functions, 26-45 lines each, 8 console calls, 2 `any` types)

**Create:**

`src/lib/auth/user-data.ts`:

- `fetchUserRecord(supabase)` -- 8 lines
- `fetchUserOrganisations(userId)` -- 6 lines
- `fetchUserRoles(userId)` -- 6 lines
- `getUserData()` -- <=12 lines orchestrator

`src/lib/auth/session.ts`:

- `buildUpdatePayload()` -- 3 lines
- `executeLastLoginUpdate(userId)` -- 6 lines
- `updateLastLogin(userId)` -- <=8 lines

`src/lib/auth/role-router.ts`:

- `getDashboardPath(role)` -- <=10 lines (lookup map)
- `redirectToRoleDashboard(router, role)` -- <=6 lines

**Fix:** Remove all `any` types, use typed interfaces from `@/lib/types/`.

**Delete:** `lib/authUtils.ts` (or leave shim)

---

### PR A4 -- Split template utils

**Branch:** `refactor/5e-split-template-utils`
**Source:** `utils/template.utils.ts` (526 lines, 6 oversized functions, excessive `console.log`)

**Create:**

`src/lib/utils/date-utils.ts`:

- `formatDateDutch(date)` -- <=12 lines
- `parseFlightDates(flights)` -- 6 lines
- `calculateNights(start, end)` -- <=12 lines
- `calculateDaysAndNights(trip)` -- <=15 lines
- `calculateNightsByCity(trip)` -- <=15 lines

`src/lib/utils/template-utils.ts`:

- `resolveTripTemplate(template, trip)` -- <=15 lines orchestrator
- `getFlightsByType(flights, type)` -- <=12 lines
- `generateFullFlightDetails(flights)` -- <=12 lines
- `searchExtrasArray(extras, name)` -- <=10 lines
- `extractExtraPrice(extra)` -- <=8 lines
- `findExtraByName(extras, name)` -- <=12 lines

**Fix:** Remove ALL `console.log` statements (there are ~15). Fix all `any` types.

**Delete:** `utils/template.utils.ts` and the `utils/` directory.

---

## Stream B: Components

> **Assigned to:** Person 2
> **PRs:** B1, B2, B3

### PR B1 -- Move non-ui components

**Branch:** `refactor/5e-components-non-ui`

**Move these files:**

| Source                                           | Destination                                          |
| ------------------------------------------------ | ---------------------------------------------------- |
| `components/booking/DesktopBookingView.tsx`      | `src/components/booking/DesktopBookingView.tsx`      |
| `components/booking/TemplateVariableToolbar.tsx` | `src/components/booking/TemplateVariableToolbar.tsx` |
| `components/pilgrim/MailLogSection.tsx`          | `src/components/pilgrim/MailLogSection.tsx`          |
| `components/public/BookingNotFound.tsx`          | `src/components/public/BookingNotFound.tsx`          |
| `components/public/PublicPageLayout.tsx`         | `src/components/public/PublicPageLayout.tsx`         |
| `components/DiscountCodeModal.tsx`               | `src/components/booking/DiscountCodeModal.tsx`       |
| `components/GuideHeader.tsx`                     | `src/components/ui/GuideHeader.tsx`                  |
| `components/PieChart.tsx`                        | `src/components/ui/PieChart.tsx`                     |
| `components/TripSchedule.tsx`                    | `src/components/ui/TripSchedule.tsx`                 |

**For each file:** Fix `console.log`, `any` types, functions >15 lines. Update imports.

**For DesktopBookingView.tsx:** Replace 28 destructured props with typed prop groups:

```typescript
interface TripDataProps { trip: Trip; formattedStartDate: string; ... }
interface BrandingProps { headerImageUrl: string | null; ... }
interface DesktopBookingViewProps { tripData: TripDataProps; branding: BrandingProps; ... }
```

---

### PR B2 -- Split MobileBookingView

**Branch:** `refactor/5e-split-mobile-booking`
**Source:** `components/booking/MobileBookingView.tsx` (2321 lines -- mega-component)

**Split into:**

| File                                                    | Max Lines | Responsibility                          |
| ------------------------------------------------------- | --------- | --------------------------------------- |
| `src/components/booking/MobileBookingView.tsx`          | 100       | Shell: state management + step routing  |
| `src/components/booking/mobile/MobileBookingHeader.tsx` | 80        | Trip hero image + title                 |
| `src/components/booking/mobile/MobilePersonsStep.tsx`   | 150       | Persons count selection                 |
| `src/components/booking/mobile/MobileRoomsStep.tsx`     | 150       | Room type selection                     |
| `src/components/booking/mobile/MobileExtrasStep.tsx`    | 150       | Extras selection                        |
| `src/components/booking/mobile/MobileSummaryStep.tsx`   | 150       | Booking summary + submit                |
| `src/components/booking/mobile/MobilePricingBar.tsx`    | 60        | Sticky bottom pricing bar               |
| `src/lib/utils/booking-transport-utils.ts`              | 30        | `isIntercityTransport()` + date helpers |

**Rules per sub-component:**

- No `any` types -- define proper interfaces
- Max 3 props -- use typed prop objects
- No business logic -- pure UI + event handlers
- Functions within component: <=15 lines each

---

### PR B3 -- Move ui components

**Branch:** `refactor/5e-components-ui`

**Move all 33 files** from `components/ui/` to `src/components/ui/`.

**Files requiring refactoring (functions >15 lines):**

| File                     | Violation                   | Fix                                                                        |
| ------------------------ | --------------------------- | -------------------------------------------------------------------------- |
| `PilgrimImportModal.tsx` | `handleImport()` = 46 lines | Split into `validateImportFile`, `uploadImportFile`, `handleImportSuccess` |
| `TripSettingsModal.tsx`  | `handleSave()` = 24 lines   | Split into `persistTripSettings`, `handleSaveSuccess`, `handleSaveError`   |

**For all files:** Remove `console.log`, fix `any` types.

---

## Stream C: Auth + Public Pages

> **Assigned to:** Person 2 (after Stream B) or Person 3
> **PRs:** C1-C7

### General pattern for page moves

1. Create target directory in `src/app/`
2. Move page files (page.tsx + any co-located components)
3. Update imports to use `@/` paths pointing to `src/`
4. Run verification checks

### PR C1 -- Move (auth) pages

**Branch:** `refactor/5e-app-auth-pages`

Move:

- `app/(auth)/login/page.tsx` -> `src/app/(auth)/login/page.tsx`
- `app/(auth)/signup/page.tsx` -> `src/app/(auth)/signup/page.tsx`
- `app/(auth)/forgot-password/page.tsx` -> `src/app/(auth)/forgot-password/page.tsx`
- `app/(auth)/reset-password/page.tsx` -> `src/app/(auth)/reset-password/page.tsx`

Update imports from `@/lib/authUtils` to `@/lib/auth/user-data` (if A3 is merged) or use shim.

### PR C2 -- Move public book pages

**Branch:** `refactor/5e-public-book`

Move entire `app/(public)/book/[orgSlug]/[tripSlug]/` directory including all page files and co-located components.

### PR C3 -- Move public booking result pages

**Branch:** `refactor/5e-public-booking`

Move `app/(public)/booking/cancel/page.tsx` and `app/(public)/booking/success/page.tsx` + `BookingSuccessTracker.tsx`.

### PR C4 -- Move public pay page

**Branch:** `refactor/5e-public-pay`

Move `app/(public)/pay/[id]/page.tsx` + `CloseButton.tsx` + `PaymentClient.tsx`.

### PR C5 -- Move auth callback

**Branch:** `refactor/5e-app-auth-callback`

Move `app/auth/callback/route.ts`.

### PR C6 -- Move booking complete-profile

**Branch:** `refactor/5e-app-booking-profile`

Move `app/booking/complete-profile/page.tsx` + `CompleteProfileForm.tsx`.

### PR C7 -- Move misc pages

**Branch:** `refactor/5e-misc-pages`

Move `app/debug-user/page.tsx`, `app/test-amadeus-schedule/page.tsx`, `app/dashboard/page.tsx`, `app/layout.tsx`, `app/page.tsx`.

---

## Stream D: Actions

> **Assigned to:** Person 3
> **PRs:** D1-D8
> **Depends on:** PR 0C (branding service) for D1-D7

### PR D1 -- Extract discount validation service

**Branch:** `refactor/5e-discount-service`
**Source:** `lib/actions/validate-discount.ts` (`validateDiscountCode()` = 201 lines)

**Create in `src/lib/services/discount/`:**

| File                                      | Functions                                    | Lines each |
| ----------------------------------------- | -------------------------------------------- | ---------- |
| `discount-validation-orchestrator.ts`     | `validateDiscountCode(code, tripId, amount)` | <=20       |
| `discount-code-loader.ts`                 | `fetchDiscountCode(code)`                    | <=8        |
| `discount-calculator.ts`                  | `calculateDiscountResult(discount, amount)`  | <=15       |
| `discount-validators/active-validator.ts` | `validateDiscountActive(discount)`           | <=8        |
| `discount-validators/date-validator.ts`   | `validateDiscountDate(discount)`             | <=10       |
| `discount-validators/usage-validator.ts`  | `validateDiscountUsage(discount)`            | <=8        |
| `discount-validators/trip-validator.ts`   | `validateDiscountTrip(discount, tripId)`     | <=8        |

**Update:** `lib/actions/validate-discount.ts` becomes thin wrapper calling orchestrator.

---

### PR D2 -- Extract guide service

**Branch:** `refactor/5e-guide-service`
**Source:** `lib/actions/guides.ts` (`createGuide()` = 341 lines, 7 mixed concerns)

**Create in `src/lib/services/guide/`:**

| File                             | Responsibility                            |
| -------------------------------- | ----------------------------------------- |
| `guide-creation-orchestrator.ts` | Main orchestrator (<=20 lines)            |
| `auth-user-finder.ts`            | Pagination + search via auth-user-service |
| `guide-profile-creator.ts`       | DB insert (<=15 lines)                    |
| `guide-email-handler.ts`         | Email trigger (<=10 lines)                |

**Update:** Action becomes: parse formData -> call orchestrator -> revalidatePath -> return (<=15 lines).

---

### PR D3 -- Extract invoice service

**Branch:** `refactor/5e-invoice-service`
**Source:** `lib/actions/invoice.ts` (3 functions at 84-144 lines, 107-line helper, `any` types)

**Create in `src/lib/services/invoice/`:**

| File                        | Functions                                                                                       |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `invoice-service.ts`        | `fetchInvoiceData`, `fetchPilgrimsForInvoice`, `generateInvoiceLines`, `emailInvoiceToCustomer` |
| `invoice-line-generator.ts` | `groupPilgrimsByRoom`, `buildRoomLine`, `buildExtrasLines`                                      |

**Fix:** Add `InvoiceLine` and `InvoiceGroup` interfaces. Remove all `any` types.

---

### PR D4 -- Refactor finance action

**Branch:** `refactor/5e-finance-action`
**Source:** `lib/actions/finance.ts` (`updateInvoiceStatus()` = 112 lines)

Split into:

- `validateInvoicePermission(userId, invoiceId)` -- 10 lines
- `executeInvoiceUpdate(invoiceId, status)` -- 8 lines
- `revalidateInvoicePaths(invoiceId)` -- 5 lines
- `updateInvoiceStatus(invoiceId, status)` -- <=12 lines orchestrator

---

### PR D5 -- Refactor booking action

**Branch:** `refactor/5e-booking-action`
**Source:** `lib/actions/booking.ts` (`resendBookingCompletionEmail()` = 63+ lines)

After extraction, action becomes:

```typescript
export async function resendBookingCompletionEmail(bookingId: string): Promise<void> {
  const branding = await getOrganizationBranding(bookingId);
  await sendBrandedBookingConfirmation(bookingId, branding);
  revalidatePath('/dashboard');
}
```

---

### PR D6 -- Refactor pilgrims action

**Branch:** `refactor/5e-pilgrims-action`
**Source:** `lib/actions/pilgrims.ts` (`resetPilgrimPassword()` = 103 lines)

Split into: `fetchPilgrimAuthId`, `generatePasswordResetToken`, `sendPasswordResetEmail` + orchestrator.

---

### PR D7 -- Move organizer discount-codes

**Branch:** `refactor/5e-discount-codes-action`
**Depends on:** D1

Move `lib/actions/organizer/discount-codes.ts` -> `src/lib/actions/organizer/discount-codes.ts`.
Replace inline `createClient()` with `getSupabaseAdmin()`.

---

### PR D8 -- Move app/actions

**Branch:** `refactor/5e-app-actions`

Move `app/actions/analytics.ts` -> `src/app/actions/analytics.ts`.
Fix `any` types.

---

## Stream E: API Routes

> **Assigned to:** Person 5 + Person 6 (or Person 3 after Stream D)
> **PRs:** E1-1 through E2-7

### Sub-stream E1: Booking + Internal APIs

#### PR E1-1 -- Booking creation service

**Branch:** `refactor/5e-api-booking-create`
**Source:** `app/api/booking/create/route.ts` (481 lines)

**Create:** `src/lib/services/booking/booking-creation-service.ts`

Functions:

- `validateTripAvailability(tripId)` -- 8 lines
- `enrichRoomPricing(selection, tripId)` -- <=15 lines
- `enrichExtrasPricing(extras, orgId, tripId)` -- <=15 lines
- `createBookingRecord(data)` -- 10 lines
- `createCashBookingAlert(bookingId, orgId)` -- 8 lines
- `BookingCreationService.create(data)` -- <=15 lines orchestrator

Route becomes 15-25 line thin handler.

#### PR E1-2 -- Checkout service

**Branch:** `refactor/5e-api-booking-checkout`
**Source:** `app/api/booking/[bookingId]/checkout/route.ts` (228 lines)

**Create:** `src/lib/services/payment/checkout-service.ts`

#### PR E1-3 -- Draft service

**Branch:** `refactor/5e-api-booking-drafts`
**Source:** `app/api/booking/save-draft/route.ts` (71 lines) + `upload-draft/route.ts` (158 lines)

**Create:** `src/lib/services/booking/draft-service.ts`

#### PR E1-4 -- Process completion (LARGEST API route)

**Branch:** `refactor/5e-api-booking-completion`
**Source:** `app/api/booking/process-completion/route.ts` (1029 lines -- 7 responsibilities)

**Create 6 service files:**

| File                                                        | Responsibility                 |
| ----------------------------------------------------------- | ------------------------------ |
| `src/lib/services/booking/completion-service.ts`            | RPC call orchestration         |
| `src/lib/services/pilgrim/pilgrim-creation-service.ts`      | Auth user + public user upsert |
| `src/lib/services/storage/document-migration-service.ts`    | Draft -> final storage move    |
| `src/lib/services/booking/completion-enrichment-service.ts` | Data transformation before RPC |
| `src/lib/services/booking/completion-alert-service.ts`      | Alert creation logic           |
| `src/lib/services/document/document-check-service.ts`       | Passport/visa validation       |

Route becomes 25-line orchestrator.

#### PR E1-5 -- Internal routes

**Branch:** `refactor/5e-api-internal`

Move and extract services for:

- `send-booking-confirmation` (504 lines) -- uses branding, booking lines, payment calculation, email
- `send-payment-receipt` (203 lines)
- `send-payment-reminder` (121 lines)
- `send-profile-reminder` (107 lines)

**Shared services created:**

- `src/lib/services/booking/booking-lines-service.ts`
- `src/lib/services/payment/payment-calculation-service.ts`

---

### Sub-stream E2: Auth + Admin + Cron + Other APIs

#### PR E2-1 -- Auth API routes

**Branch:** `refactor/5e-api-auth`

**Create:** `src/lib/services/auth/auth-user-service.ts`

- `findUserByEmail(email)` -- <=15 lines (handles pagination)
- `createAuthUserWithCheck(email, password?)` -- <=15 lines
- `deleteAuthUserByEmail(email)` -- <=12 lines

Move all 5 auth routes.

#### PR E2-2 -- Admin API routes

**Branch:** `refactor/5e-api-admin`

**Create:** `src/lib/services/finance/finance-report-service.ts`

Move 4 admin routes: finance, metrics, statistieken, users.

#### PR E2-3 -- Cron routes (SECOND LARGEST)

**Branch:** `refactor/5e-api-cron`
**Source:** `app/api/cron/daily-checks/route.ts` (1076 lines)

**Create in `src/lib/services/alerts/`:**

| File                       | Responsibility              |
| -------------------------- | --------------------------- |
| `alert-service.ts`         | Create + deduplicate alerts |
| `overdue-payment-check.ts` | Check overdue bookings      |
| `visa-check.ts`            | Check missing visa docs     |
| `passport-check.ts`        | Check expiring passports    |
| `missing-guide-check.ts`   | Check trips without guides  |
| `unpriced-room-check.ts`   | Check unpriced room types   |

#### PR E2-4 -- Pilgrim API routes

**Branch:** `refactor/5e-api-pilgrims`

**Create:**

- `src/lib/services/storage/file-path-extractor.ts` -- single source of truth for URL-to-path
- `src/lib/services/storage/storage-cleanup-service.ts`
- `src/lib/services/pilgrim/pilgrim-deletion-service.ts`

#### PR E2-5 -- Trip API routes

**Branch:** `refactor/5e-api-trips`

**Create:** `src/lib/services/trip/trip-creation-service.ts`

Move all 7 trip routes. Largest: `schedule/route.ts` (741 lines), `refresh-groups/route.ts` (426 lines).

#### PR E2-6 -- Upload routes

**Branch:** `refactor/5e-api-upload`

**Create:** `src/lib/services/storage/file-upload-service.ts`

- `validateFileType(file, allowed)` -- 5 lines
- `validateFileSize(file, maxMb)` -- 3 lines
- `uploadWithReplacement(bucket, path, file, oldUrl?)` -- <=15 lines

All 12 upload routes delegate to this service.

#### PR E2-7 -- Remaining API routes

**Branch:** `refactor/5e-api-remaining`

Move: flights, guides, health, import, organisaties, organisatoren, organizer, subscription-plans, users, weather.

Large files needing service extraction:

- `import/pilgrims/route.ts` (1121 lines)
- `organizer/bookings/[bookingId]/invoice/route.ts` (484 lines)

---

## Stream F: Dashboard Pages

> **Assigned to:** Person 4
> **PRs:** F1-1 through F2-6

### General pattern

1. Create branch
2. Move page files + co-located components to `src/app/dashboard/...`
3. Update imports
4. Fix violations (console.log, any types, long functions)
5. Run checks
6. Create PR

### Sub-stream F1: Admin Dashboard

| PR   | Branch                           | Files to Move                                                                              |
| ---- | -------------------------------- | ------------------------------------------------------------------------------------------ |
| F1-1 | `refactor/5e-admin-page`         | `app/dashboard/admin/page.tsx`                                                             |
| F1-2 | `refactor/5e-admin-abonnementen` | `app/dashboard/admin/abonnementen/` (page.tsx + organisatie/[id] + plan/[id] + plan/nieuw) |
| F1-3 | `refactor/5e-admin-finance`      | `app/dashboard/admin/finance/page.tsx`                                                     |
| F1-4 | `refactor/5e-admin-gebruikers`   | `app/dashboard/admin/gebruikers/page.tsx` + `[id]/page.tsx`                                |
| F1-5 | `refactor/5e-admin-organisaties` | `app/dashboard/admin/organisaties/` (4 pages)                                              |
| F1-6 | `refactor/5e-admin-statistieken` | `app/dashboard/admin/statistieken/page.tsx`                                                |

### Sub-stream F2: Organisator Dashboard

| PR   | Branch                                | Files to Move                                                      |
| ---- | ------------------------------------- | ------------------------------------------------------------------ |
| F2-1 | `refactor/5e-organisator-page`        | `app/dashboard/organisator/page.tsx`                               |
| F2-2 | `refactor/5e-organisator-begeleiders` | `app/dashboard/organisator/begeleiders/` (3 pages)                 |
| F2-3 | `refactor/5e-organisator-boekingen`   | `app/dashboard/organisator/boekingen/` (8 pages)                   |
| F2-4 | `refactor/5e-organisator-pelgrims`    | `app/dashboard/organisator/pelgrims/` (3 pages)                    |
| F2-5 | `refactor/5e-organisator-reizen`      | `app/dashboard/organisator/reizen/` (7 pages)                      |
| F2-6 | `refactor/5e-organisator-remaining`   | feedback/, meldingen/, mijn-organisatie/, organisatoren/ (6 pages) |

**Note:** Some pages are very large (reizen/[id]/page.tsx = 6814 lines). For these:

- Move first, fix immediate violations (console.log, any)
- Create follow-up PRs for component extraction if needed

---

## Phase 2: Finalization

> **Assigned to:** Person 1
> **PRs:** Z1, Z2, Z3

### PR Z1 -- Cleanup root directories

**Branch:** `refactor/5e-cleanup-root`

1. Delete all re-export shims in `lib/` that point to `src/`
2. Delete empty `lib/`, `components/`, `utils/` directories
3. Update any remaining imports
4. Run all checks

### PR Z2 -- Enforce structure

**Branch:** `refactor/5e-enforce-structure`

1. `eslint.config.mjs`: Change `project-structure/folder-structure` from `warn` to `error`
2. `check-folder-limits.py`: Enable `--strict` mode
3. `.github/workflows/ci-pr.yml`: Remove `continue-on-error: true` from lint/format/folder steps

### PR Z3 -- Update docs

**Branch:** `refactor/5e-update-docs`

1. Update `CLAUDE.md` architecture section for `src/` structure
2. Mark 5E complete in `docs/refactor/phase-5-refactor.md`

---

## Troubleshooting

### Import errors after move

If `@/lib/something` breaks, check:

1. Does it exist in `src/lib/something`? If yes, the path should resolve.
2. Is there a shim at the old location re-exporting from `src/`?
3. Was `tsconfig.json` updated in PR 0B?

### Circular dependencies

If you get circular import errors:

1. Move the shared type/interface to `src/lib/types/`
2. Import from the types barrel instead of from the service directly
3. Use async imports in service methods to break cycles

### Build failures in unrelated files

Remember: errors from files **outside** your modified scope may be ignored. Focus only on files in your PR scope passing checks.

### Large page files (>1000 lines)

For pages like `reizen/[id]/page.tsx` (6814 lines):

1. Move as-is first
2. Fix immediate 5E violations (console.log, any, inline clients)
3. Create a follow-up PR for component extraction
4. Do NOT try to refactor everything in one PR

---

## Quick Reference: Verification Commands

```bash
# Run all checks
pnpm lint && pnpm build && pnpm format:check && pnpm type-check && pnpm check:folders && pnpm check:structure

# Fix formatting
pnpm format

# Check a specific file for violations
npx eslint src/lib/services/branding/branding-service.ts
```
