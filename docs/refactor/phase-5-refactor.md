# Phase 5 — Detailed Refactor Execution Plan

> **Status:** IN PROGRESS — Step 0 complete, 5A next
> **Risk:** MEDIUM-HIGH
> **Safety nets:** CI pipeline, OTAP deployment street, test scaffolding from Phases 1–4
> **Rule:** Every file that moves to `src/` must be **fully refactored and passing all checks** before the commit. No debt carried forward.

---

## Overview & Goals

After Phase 5:

- [ ] Project structure migrated from flat root to `src/`
- [ ] `lib/database.ts` (275KB god file) split into 11 domain repositories
- [ ] `lib/email.ts` (988 lines) split into 11 focused email modules
- [ ] All Supabase admin clients use a single singleton (`getSupabaseAdmin()`)
- [ ] All high-traffic API routes validated with Zod schemas
- [ ] Business logic extracted from routes into a service layer
- [ ] `lib/types.ts` (615 lines) split into domain type files
- [ ] `eslint-plugin-project-structure` promoted from `warn` → `error`
- [ ] `check-folder-limits.py` runs in `--strict` mode in CI
- [ ] `continue-on-error: true` removed from lint, format:check, check:folders CI steps
- [ ] `pnpm build`, `pnpm lint`, `pnpm test` all pass cleanly

**After each sub-phase:** push to `develop` → smoke test on `test.rihlaah.nl` → PR to `main` → smoke test on `staging.rihlaah.nl`.

---

## Step 0 — Repository Cleanup (Pre-5A) ✅ DONE

See `docs/refactor/phase-5-step-0-repo-cleanup.md` for the full execution log.

### Summary of what was done

| Area                     | Result                                                                                                  |
| ------------------------ | ------------------------------------------------------------------------------------------------------- |
| `tsconfig.tsbuildinfo`   | Deleted                                                                                                 |
| `sql/` (201 files)       | Moved to `rihlaah-backend/src/database/` (migrations/, fixes/, debug/)                                  |
| `migrations/` (66 files) | Moved to `rihlaah-backend/src/database/migrations/`                                                     |
| Backend scripts (16)     | Moved to `rihlaah-backend/scripts/`                                                                     |
| Backend docs (31)        | Moved to `rihlaah-backend/docs/backend/`                                                                |
| Markdown docs            | Organized into `docs/analysis/`, `phases/`, `refactor/`, `testing/`, `features/`, `debug/`              |
| `public/`                | Subfolders scaffolded: `icons/`, `illustrations/`, `logos/`, `travel/`, `templates/` — files move in 5E |
| `src/` skeleton          | All target directories created with `.keep` files                                                       |
| Build artifacts          | Deleted (`build-output.log`, `.textClipping`, `.cache.json`)                                            |

Branch: `refactor/phase-5-structure-analysis` (platform) + `refactor/phase-5-backend-structure` (backend)

### 0.3 Environment Variable Audit (Analysis Only — No Changes Yet)

| Variable                            | Current Scope | Status     | Notes                                                          |
| ----------------------------------- | ------------- | ---------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`          | Public        | Correct    | Required by Supabase SSR                                       |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`     | Public        | Correct    | Required for browser client                                    |
| `SUPABASE_SERVICE_ROLE_KEY`         | Private       | Correct    | Server-side only                                               |
| `NEXT_PUBLIC_AMADEUS_CLIENT_ID`     | Public        | **WRONG**  | API key — must NOT be `NEXT_PUBLIC_`                           |
| `NEXT_PUBLIC_AMADEUS_CLIENT_SECRET` | Public        | **WRONG**  | API secret — must NOT be `NEXT_PUBLIC_`                        |
| `NEXT_PUBLIC_SITE_URL`              | Public        | Correct    | Used in OG tags / canonical links                              |
| `ADMIN_SECRET`                      | Private       | Correct    | Internal API auth header                                       |
| `CRON_SECRET`                       | Private       | Correct    | Cron job auth header                                           |
| `NEXT_APP_CRON_SECRET`              | Private       | **Verify** | Possibly redundant with `CRON_SECRET` — remove in 5E if unused |
| `STRIPE_SECRET_KEY`                 | Private       | Correct    | Never expose to client                                         |
| `STRIPE_WEBHOOK_SECRET`             | Private       | Correct    | Webhook signature verification                                 |
| `RESEND_API_KEY`                    | Private       | Correct    | Email service                                                  |

**Action in Phase 5E:** Rename `NEXT_PUBLIC_AMADEUS_*` → `AMADEUS_*` and update all usages in `lib/flight-api.ts`.

### 0.4 Public Folder Target Structure (Scaffolded ✅ — Files Move During 5E)

```
public/
├── icons/          # Arrow_icon, Calendar_icon, Copy_icon, Edit_icon, Guide_icon,
│                   # Location_icon, Plus_icon, Trash_icon, ideal_icon, mastercard_icon,
│                   # visa_icon, bancontact_logo, cc_icon_analytics
├── illustrations/  # 404-PageNotFound.png, payment_failed_icon, systemerror_icon
├── logos/          # Rihlah logo variants, r-logo.png
├── travel/         # bus.png, trein.png, umrah.png, heenvlucht.png, terugvlucht.png, verblijf.png
└── templates/      # pelgrims-import-template.xlsx
```

### 0.5 Root Folder Structure (Current — Step 0 Complete ✅)

```
rihlaah-platform/
├── src/                    # Target for source migration (skeleton in place, 5A next)
├── public/                 # Static assets (subfolders scaffolded, files flat until 5E)
│   ├── icons/
│   ├── illustrations/
│   ├── logos/
│   ├── travel/
│   └── templates/
├── docs/
│   ├── analysis/           # Architecture audits and deep-dives
│   ├── phases/             # Fase-* implementation summaries
│   ├── refactor/           # Phase roadmap plans (this file lives here)
│   ├── testing/            # Test plans and regression docs
│   ├── features/           # Feature specs and flow docs
│   └── debug/              # Debugging guides
├── e2e/                    # Playwright E2E tests
├── perf/                   # k6 performance tests
├── scripts/                # Platform tooling only (check-folder-limits.py, folderStructure.mjs)
├── supabase/               # Supabase config + edge functions
├── .github/workflows/
├── package.json, tsconfig.json, next.config.ts, etc.
```

> `sql/`, `migrations/` — removed from platform, now live in `rihlaah-backend/src/database/`

---

## Sub-phase 5A — src/ Migration + Supabase Centralization

### 5A.1 Create Directory Skeleton

Create all target directories in `src/` (empty, with placeholder index files where needed). No source files moved yet.

```
src/
├── app/
├── components/
│   ├── booking/
│   ├── ui/
│   ├── public/
│   └── pilgrim/
├── emails/
├── hooks/
├── lib/
│   ├── actions/
│   │   └── organizer/
│   ├── auth/
│   ├── constants/
│   ├── email/
│   ├── helpers/
│   ├── repositories/
│   ├── services/
│   │   ├── alerts/
│   │   ├── auth/
│   │   ├── booking/
│   │   ├── branding/
│   │   ├── discount/
│   │   │   └── discount-validators/
│   │   ├── document/
│   │   ├── finance/
│   │   ├── flight/
│   │   ├── guide/
│   │   ├── invoice/
│   │   ├── payment/
│   │   ├── pilgrim/
│   │   ├── room-assignment/
│   │   ├── storage/
│   │   └── trip/
│   ├── storage/
│   ├── supabase/
│   ├── types/
│   ├── utils/
│   └── validations/
└── middleware.ts
```

**Commit:** `chore: create src/ directory skeleton`

### 5A.2 Update Path Aliases

**`tsconfig.json`:**

```json
{
  "compilerOptions": {
    "paths": {
      "@/*": ["./src/*"]
    }
  }
}
```

**`vitest.config.ts`:**

```typescript
resolve: {
  alias: { '@': path.resolve(__dirname, './src') }
}
```

**Commit:** `chore: update @/ path alias to src/`

### 5A.3 Update folderStructure.mjs

Add `structureRoot: 'src'` and update all structure paths to use the new `src/` layout. The `app/` directory inside `src/` remains ignored (Next.js controls naming there).

**Commit:** `chore: update folderStructure.mjs for src/ root`

### 5A.4 Create Supabase Client Singletons

**`src/lib/supabase/admin.ts`** — singleton service-role client:

```typescript
import { createClient, SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Missing Supabase environment variables');
  client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
  return client;
}
```

**`src/lib/supabase/browser.ts`** — browser client (moved from `lib/supabaseClient.ts`, no changes needed):

```typescript
import { createBrowserClient } from '@supabase/ssr';

export function createSupabaseBrowserClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
```

**`src/lib/supabase/server.ts`** — server component factory (per-request, cookie-based):

```typescript
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createSupabaseServerClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (c) =>
          c.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    },
  );
}
```

**`src/lib/supabase/index.ts`** — re-exports:

```typescript
export { getSupabaseAdmin } from './admin';
export { createSupabaseBrowserClient } from './browser';
export { createSupabaseServerClient } from './server';
```

**Commit:** `feat: add centralized supabase client singletons in src/lib/supabase/`

### 5A.5 Move Source Files (Ordered by Dependency Depth)

Move each file/directory in this exact order. After each move: `pnpm build && pnpm lint && pnpm test`. One commit per move.

| #   | From                                  | To                                                       | Refactor Required?                        |
| --- | ------------------------------------- | -------------------------------------------------------- | ----------------------------------------- |
| 1   | `emails/`                             | `src/emails/`                                            | No (5D splits this later)                 |
| 2   | `lib/constants/countries.ts`          | `src/lib/constants/countries.ts`                         | No                                        |
| 3   | `lib/constants/nationalities.ts`      | `src/lib/constants/nationalities.ts`                     | No                                        |
| 4   | `lib/constants/medical-conditions.ts` | `src/lib/constants/medical-conditions.ts`                | No                                        |
| 5   | `lib/constants/branding.ts`           | `src/lib/constants/branding.ts`                          | Yes — see 5E                              |
| 6   | `lib/travel-data.ts`                  | `src/lib/constants/airports.ts`                          | No (rename only)                          |
| 7   | `lib/utils.ts`                        | `src/lib/helpers/utils.ts`                               | No                                        |
| 8   | `lib/api-error.ts`                    | `src/lib/helpers/api-error.ts`                           | No                                        |
| 9   | `lib/rate-limit.ts`                   | `src/lib/helpers/rate-limit.ts`                          | Yes — see 5E                              |
| 10  | `lib/roleUtils.ts`                    | `src/lib/helpers/role-utils.ts`                          | No (rename only)                          |
| 11  | `lib/roleStorage.ts`                  | `src/lib/storage/role-storage.ts`                        | No                                        |
| 12  | `lib/organisationStorage.ts`          | `src/lib/storage/organisation-storage.ts`                | No                                        |
| 13  | `lib/trip-utils.ts`                   | `src/lib/helpers/trip-utils.ts`                          | Yes — see 5E                              |
| 14  | `lib/supabaseClient.ts`               | `src/lib/supabase/browser.ts`                            | Already created in 5A.4 → DELETE original |
| 15  | `lib/supabaseAdminClient.ts`          | DELETE                                                   | Replaced by `src/lib/supabase/admin.ts`   |
| 16  | `lib/auth.ts`                         | `src/lib/auth/auth.ts`                                   | No                                        |
| 17  | `lib/authAdmin.ts`                    | `src/lib/auth/auth-admin.ts`                             | Yes — see 5E                              |
| 18  | `lib/authUtils.ts`                    | `src/lib/auth/` (split into 3 files)                     | Yes — see 5E                              |
| 19  | `lib/flight-api.ts`                   | `src/lib/services/flight/` (split into 2 files)          | Yes — see 5E                              |
| 20  | `lib/automaticRoomAssignment.ts`      | `src/lib/services/room-assignment/` (split into 3 files) | Yes — see 5E                              |
| 21  | `utils/public-page-defaults.ts`       | `src/lib/utils/public-page-defaults.ts`                  | No                                        |
| 22  | `utils/template.utils.ts`             | `src/lib/utils/` (split into 2 files)                    | Yes — see 5E                              |
| 23  | `hooks/useBookingAnalytics.ts`        | `src/hooks/useBookingAnalytics.ts`                       | Yes — see 5E                              |
| 24  | `lib/email.ts`                        | `src/lib/email/` (split into 11 files)                   | Yes — see 5D                              |
| 25  | `lib/actions/`                        | `src/lib/actions/`                                       | Yes — see 5E                              |
| 26  | `lib/database.ts`                     | `src/lib/repositories/` (split into 12 files)            | Yes — see 5C                              |
| 27  | `lib/types.ts`                        | `src/lib/types/` (split into 7 files)                    | Yes — see 5F                              |
| 28  | `components/`                         | `src/components/`                                        | Yes (some) — see 5E                       |
| 29  | `middleware.ts`                       | `src/middleware.ts`                                      | Minor — see 5E                            |
| 30  | `app/`                                | `src/app/`                                               | Yes (routes) — see 5E                     |

**Replace all admin client creations:**
After moving, search and replace all inline admin client creation in moved files:

```bash
grep -rn "createClient.*SERVICE_ROLE" src/ --include="*.ts" --include="*.tsx"
```

Each instance → `import { getSupabaseAdmin } from '@/lib/supabase/admin'`

---

## Sub-phase 5B — Zod Validation Schemas

### 5B.1 Helper: api-validation.ts

**`src/lib/helpers/api-validation.ts`:**

```typescript
import { z } from 'zod';
import { NextResponse } from 'next/server';

type Success<T> = { success: true; data: T };
type Failure = { success: false; response: NextResponse };

export function validateBody<T extends z.ZodSchema>(
  schema: T,
  body: unknown,
): Success<z.infer<T>> | Failure {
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

export function validateQueryParams<T extends z.ZodSchema>(
  schema: T,
  params: unknown,
): Success<z.infer<T>> | Failure {
  return validateBody(schema, params);
}
```

### 5B.2 Schema Files

**`src/lib/validations/common.schema.ts`:**

```typescript
import { z } from 'zod';

export const uuidSchema = z.string().uuid();
export const emailSchema = z.string().email();
export const phoneSchema = z.string().regex(/^\+?[0-9\s\-().]{7,20}$/);
export const dateStringSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const paginationSchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
});
```

**`src/lib/validations/auth.schema.ts`:**

```typescript
import { z } from 'zod';
import { emailSchema } from './common.schema';

export const createUserSchema = z.object({
  email: emailSchema,
  password: z.string().min(8).optional(),
  role: z.enum(['admin', 'organisator', 'guide', 'pilgrim']),
});
export const deleteUserSchema = z.object({ email: emailSchema });
export const passwordResetSchema = z.object({ email: emailSchema });
```

**`src/lib/validations/booking.schema.ts`:**

```typescript
import { z } from 'zod';
import { uuidSchema } from './common.schema';

export const createBookingSchema = z.object({
  trip_id: uuidSchema,
  organisation_id: uuidSchema,
  main_booker: z.object({
    voornaam: z.string().min(1),
    achternaam: z.string().min(1),
    email: z.string().email(),
    telefoon: z.string().optional(),
  }),
  room_selection: z.array(z.object({ room_type_id: uuidSchema, count: z.number().min(1) })),
  extras_selection: z
    .array(z.object({ extra_id: uuidSchema, count: z.number().min(0) }))
    .optional(),
  calculated_amounts: z.object({ total: z.number(), deposit: z.number().optional() }),
  payment_provider: z.enum(['ideal', 'bancontact', 'card', 'cash']).optional(),
});

export const saveDraftSchema = z.object({
  token: z.string().min(1),
  pilgrims: z.array(z.record(z.unknown())).min(1),
});
export const checkoutSchema = z.object({ payment_method: z.enum(['ideal', 'bancontact', 'card']) });
export const completeBookingSchema = z.object({
  token: z.string().min(1),
  pilgrims: z.array(z.record(z.unknown())).min(1),
});
export const cancelBookingSchema = z.object({
  bookingId: uuidSchema,
  reason: z.string().optional(),
});
```

**`src/lib/validations/pilgrim.schema.ts`:**

```typescript
import { z } from 'zod';
import { uuidSchema, dateStringSchema } from './common.schema';

export const pilgrimUpdateSchema = z
  .object({
    voornaam: z.string().min(1).optional(),
    achternaam: z.string().min(1).optional(),
    geboortedatum: dateStringSchema.optional(),
    nationaliteit: z.string().optional(),
    paspoortnummer: z.string().optional(),
    paspoort_vervaldatum: dateStringSchema.optional(),
    telefoonnummer: z.string().optional(),
  })
  .strip();

export const documentStatusSchema = z.object({
  documentId: uuidSchema,
  status: z.enum(['pending', 'approved', 'rejected']),
});
```

**`src/lib/validations/trip.schema.ts`:**

```typescript
import { z } from 'zod';
import { uuidSchema, dateStringSchema } from './common.schema';

export const createTripSchema = z.object({
  organisatieId: uuidSchema,
  formData: z.object({
    naam: z.string().min(1),
    startdatum: dateStringSchema,
    einddatum: dateStringSchema,
    max_pelgrims: z.number().min(1).optional(),
    prijs: z.number().min(0).optional(),
  }),
});

export const updateTripSchema = createTripSchema.partial();
export const tripSettingsSchema = z.object({
  max_groepsgrootte: z.number().min(1).optional(),
  notificaties_actief: z.boolean().optional(),
});
```

**`src/lib/validations/organization.schema.ts`:**

```typescript
import { z } from 'zod';

export const updateOrgSchema = z.object({
  naam: z.string().min(1).optional(),
  website: z.string().url().optional(),
  beschrijving: z.string().optional(),
});
export const brandingSchema = z.object({
  primaire_kleur: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  logo_url: z.string().url().optional(),
});
```

**`src/lib/validations/index.ts`** — re-exports all schemas.

**Commits:**

```
feat: add api-validation helper with validateBody wrapper
feat: add common and auth zod schemas
feat: add booking zod schemas
feat: add pilgrim, trip, and organization zod schemas
```

---

## Sub-phase 5C — Split database.ts into Domain Repositories

### Strategy

1. Create `src/lib/repositories/index.ts` as a backward-compat re-export shim first
2. Extract one repository at a time from `database.ts`
3. After all extracted: `database.ts` becomes `export * from '@/lib/repositories'`
4. Gradually update import paths in consuming files

### Repository Files

Each repository:

- Imports `getSupabaseAdmin()` from `@/lib/supabase/admin`
- Uses typed return values — no `any`
- No `console.log` — only `console.error` in catch blocks
- Follows kebab-case filename convention
- Has a single domain responsibility

| File                                               | Source in `database.ts`                                                             | Est. Lines |
| -------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------- |
| `src/lib/repositories/organization.repository.ts`  | `organisatieService.*`                                                              | ~600       |
| `src/lib/repositories/organizer.repository.ts`     | `organisatorService.*`                                                              | ~400       |
| `src/lib/repositories/user.repository.ts`          | `userService.*`                                                                     | ~300       |
| `src/lib/repositories/subscription.repository.ts`  | `subscriptionPlanService.*` + `organizationSubscriptionService.*`                   | ~500       |
| `src/lib/repositories/trip.repository.ts`          | `tripService.*`                                                                     | ~800       |
| `src/lib/repositories/pilgrim.repository.ts`       | `pilgrimService.*`                                                                  | ~700       |
| `src/lib/repositories/guide.repository.ts`         | `guideService.*`                                                                    | ~400       |
| `src/lib/repositories/group.repository.ts`         | `groupService.*`                                                                    | ~500       |
| `src/lib/repositories/room.repository.ts`          | `roomTypeCountsService.*` + `roomAvailabilityService.*` + `roomAssignmentService.*` | ~600       |
| `src/lib/repositories/booking.repository.ts`       | Booking queries extracted from API routes                                           | ~400       |
| `src/lib/repositories/trip-settings.repository.ts` | `tripSettingsService.*`                                                             | ~300       |
| `src/lib/repositories/index.ts`                    | Re-exports all above (backward compat)                                              | ~30        |

**Commit sequence (one repository per commit):**

```
refactor: create repositories/index.ts re-export shim
refactor: extract organization.repository.ts from database.ts
refactor: extract organizer.repository.ts from database.ts
refactor: extract user.repository.ts from database.ts
refactor: extract subscription.repository.ts from database.ts
refactor: extract trip.repository.ts from database.ts
refactor: extract pilgrim.repository.ts from database.ts
refactor: extract guide.repository.ts from database.ts
refactor: extract group.repository.ts from database.ts
refactor: extract room.repository.ts from database.ts
refactor: extract booking.repository.ts from database.ts
refactor: extract trip-settings.repository.ts from database.ts
refactor: replace database.ts with re-export from repositories/
```

---

## Sub-phase 5D — Split email.ts into Modules

### Email Module Files

Each file imports from `src/lib/email/client.ts` for the Resend instance and `logEmailToDB`.

| File                                    | Function(s)                                 |
| --------------------------------------- | ------------------------------------------- |
| `src/lib/email/client.ts`               | Resend singleton + `logEmailToDB(params)`   |
| `src/lib/email/booking-confirmation.ts` | `sendBrandedBookingConfirmation`            |
| `src/lib/email/booking-cancellation.ts` | `sendBrandedBookingCancellation`            |
| `src/lib/email/account-activation.ts`   | `sendBrandedActivationEmail`                |
| `src/lib/email/password-reset.ts`       | `sendBrandedPasswordResetEmail`             |
| `src/lib/email/invoice.ts`              | `sendBrandedInvoiceEmail`                   |
| `src/lib/email/payment-receipt.ts`      | `sendBrandedPaymentReceiptEmail`            |
| `src/lib/email/payment-reminder.ts`     | `sendBrandedPaymentReminderEmail`           |
| `src/lib/email/profile-reminder.ts`     | `sendBrandedProfileCompletionReminderEmail` |
| `src/lib/email/guide-activation.ts`     | `sendGuideActivationEmail`                  |
| `src/lib/email/guide-added.ts`          | `sendBrandedGuideAddedEmail`                |
| `src/lib/email/index.ts`                | Re-exports all                              |

### Legacy Functions to Delete

Before deleting, search for all callers:

```bash
grep -rn "sendBookingConfirmation\b\|sendActivationEmail\b\|sendPasswordResetEmail\b\|sendInvoiceEmail\b" src/
```

Migrate each caller to the `sendBranded*` equivalent, then delete the legacy functions.

**Commit sequence:**

```
refactor: create email/client.ts with Resend singleton
refactor: extract booking-confirmation.ts from email.ts
refactor: extract booking-cancellation.ts from email.ts
refactor: extract account-activation.ts from email.ts
refactor: extract password-reset.ts from email.ts
refactor: extract invoice.ts from email.ts
refactor: extract payment-receipt.ts from email.ts
refactor: extract payment-reminder.ts from email.ts
refactor: extract profile-reminder.ts from email.ts
refactor: extract guide-activation.ts and guide-added.ts from email.ts
refactor: add email/index.ts and remove legacy non-branded functions
refactor: delete email.ts god file
```

---

## Sub-phase 5E — Service Layer + Per-File Refactoring

> **Rule:** Functions must be ≤15 lines. No `console.log` (only `console.error` in catch). No `any` types. No inline Supabase admin client creation. Max 3 function parameters (use object if more needed).

### 5E Objectives

#### 1. Full Codebase Sweep

Iterate over **every file** inside the `src/` directory. Refactor each file to ensure it complies with:

- ESLint rules
- Prettier formatting
- Project coding standards (see `.claude/rules/clean-code.md`)
- Naming conventions (kebab-case files, meaningful names)
- Folder structure rules (enforced by `eslint-plugin-project-structure` and `check-folder-limits.py`)

#### 2. Enforce Project Checks

Ensure the entire codebase (especially modified files) passes all project checks. Reference rules from `package.json` and related configs.

| Command                | What it runs                | Expectation                 |
| ---------------------- | --------------------------- | --------------------------- |
| `pnpm lint`            | `eslint . --max-warnings 0` | Zero warnings, zero errors  |
| `pnpm build`           | `next build --turbopack`    | Clean build, no type errors |
| `pnpm check:folders`   | Folder limit enforcement    | All limits respected        |
| `pnpm check:structure` | Structure validation        | All rules pass              |

#### 3. Duplicate Code Detection & Refactoring

While iterating through files, detect and consolidate duplicate logic:

**What to look for:**

- Repeated constants (e.g., `const hour = 3600`, magic numbers)
- Common utility functions (e.g., `toUpperCase`, `formatDate`, `createRandomColor`)
- Duplicated fetch/query patterns
- Repeated validation logic

**How to handle duplicates:**

- Consolidate into shared modules
- Move reusable logic into appropriate locations:
  - `utils/` — pure utility functions
  - `lib/` — shared business logic
  - Other appropriate shared folders based on project conventions
- Replace **all** duplicate usages with imports from the shared implementation

#### 4. Refactoring Standards

- Do **not** break existing functionality
- Avoid unnecessary abstractions
- Keep functions small and focused (≤15 lines)
- Maintain consistency with existing architecture
- Respect folder limits and structure rules enforced by scripts

#### 5. Important Constraint

- Errors from files **outside** the modified scope may be ignored
- All newly created or modified code **must** pass all checks cleanly

#### 6. Tracking & Reporting

During the process, keep track of:

- [ ] Files modified
- [ ] Duplicates found
- [ ] Utilities extracted
- [ ] Refactoring patterns applied

Report findings at the end of 5E execution.

---

### 5E Prerequisites (before starting file migrations)

**Environment variable renames:**

| Old name                            | New name                | File to update      |
| ----------------------------------- | ----------------------- | ------------------- |
| `NEXT_PUBLIC_AMADEUS_CLIENT_ID`     | `AMADEUS_CLIENT_ID`     | `lib/flight-api.ts` |
| `NEXT_PUBLIC_AMADEUS_CLIENT_SECRET` | `AMADEUS_CLIENT_SECRET` | `lib/flight-api.ts` |

Also verify: `NEXT_APP_CRON_SECRET` — possibly redundant with `CRON_SECRET`. Check all cron route handlers and remove if unused.

> **Backend note:** Any edge functions in `rihlaah-backend` referencing `NEXT_PUBLIC_AMADEUS_*` must also be updated to `AMADEUS_*` at the same time.

**public/ asset moves** (subfolders were scaffolded in Step 0):

Move all flat `public/*.png` and `public/*.xlsx` files into their target subfolders (`icons/`, `illustrations/`, `logos/`, `travel/`, `templates/`) and update all `next/image` `src` paths accordingly.

**Root folder final cleanup:**

Move any remaining flat files from root that still belong in `src/` after 5A–5D are complete.

---

### lib/auth.ts → src/lib/auth/auth.ts

**Status:** Compliant (48 lines, all functions ≤11 lines).
**Action:** Move as-is. Update import from `./supabaseClient` → `@/lib/supabase/browser`.

---

### lib/authAdmin.ts → src/lib/auth/auth-admin.ts

**Violations:** `createAuthUser()` = 37 lines, `deleteAuthUser()` = 24 lines, 4 console calls.

**Refactored structure:**

```typescript
// src/lib/auth/auth-admin.ts

function buildCreatePayload(email: string, password?: string): CreateUserPayload { ... } // 5 lines
function buildDeletePayload(email: string): DeleteUserPayload { ... } // 3 lines
async function callAdminApi(path: string, payload: object): Promise<Response> { ... } // 8 lines
export async function createAuthUser(email: string, password?: string): Promise<void> { ... } // ≤10 lines
export async function deleteAuthUser(email: string): Promise<void> { ... } // ≤8 lines
```

Remove all `console.log`. Keep `console.error` in catch blocks.

---

### lib/authUtils.ts → src/lib/auth/ (split into 3 files)

**Violations:** All 4 functions exceed 15 lines (26–45 lines each), 8 console calls, 2 `any` types.

**`src/lib/auth/user-data.ts`:**

```typescript
async function fetchUserRecord(supabase: SupabaseClient): Promise<UserRecord | null> { ... } // 8 lines
async function fetchUserOrganisations(userId: string): Promise<Organisation[]> { ... } // 6 lines
async function fetchUserRoles(userId: string): Promise<Role[]> { ... } // 6 lines
export async function getUserData(): Promise<UserData | null> { ... } // ≤12 lines orchestrator
```

**`src/lib/auth/session.ts`:**

```typescript
function buildUpdatePayload(): LastLoginPayload { ... } // 3 lines
async function executeLastLoginUpdate(userId: string): Promise<void> { ... } // 6 lines
export async function updateLastLogin(userId: string): Promise<void> { ... } // ≤8 lines
```

**`src/lib/auth/role-router.ts`:**

```typescript
function getDashboardPath(role: UserRole): string { ... } // ≤10 lines (lookup map)
export function redirectToRoleDashboard(router: AppRouterInstance, role: UserRole): void { ... } // ≤6 lines
```

Remove all `any` types — use typed interfaces from `@/lib/types/`.

---

### lib/roleUtils.ts → src/lib/helpers/role-utils.ts

**Status:** Compliant (60 lines, all functions ≤3 lines).
**Action:** Move as-is. Rename file: `roleUtils` → `role-utils`.

---

### lib/roleStorage.ts → src/lib/storage/role-storage.ts

**Status:** Compliant (24 lines, all functions ≤4 lines).
**Action:** Move as-is.

---

### lib/organisationStorage.ts → src/lib/storage/organisation-storage.ts

**Status:** Compliant (53 lines, all functions ≤9 lines).
**Action:** Move as-is.

---

### lib/utils.ts → src/lib/helpers/utils.ts

**Status:** Compliant (25 lines, all functions ≤6 lines).
**Action:** Move as-is.

---

### lib/api-error.ts → src/lib/helpers/api-error.ts

**Status:** Compliant. `console.error` in error handler is acceptable.
**Action:** Move as-is.

---

### lib/rate-limit.ts → src/lib/helpers/rate-limit.ts

**Violation:** `rateLimit()` = 17 lines.

**Refactored structure:**

```typescript
interface TokenBucket { tokens: number; lastRefill: number; }

function createBucket(): TokenBucket { ... } // 3 lines
function refillBucket(bucket: TokenBucket, interval: number): void { ... } // 5 lines
function consumeToken(bucket: TokenBucket, limit: number): boolean { ... } // 5 lines
export function rateLimit(options: RateLimitOptions): RateLimiter { ... } // ≤12 lines
```

---

### lib/trip-utils.ts → src/lib/helpers/trip-utils.ts

**Violation:** `calculateTripStatus()` = 17 lines.

**Refactored structure:**

```typescript
function isTripOngoing(startDate: string, endDate: string): boolean { ... } // 3 lines
function isTripArchived(endDate: string): boolean { ... } // 3 lines
export function calculateTripStatus(trip: Pick<Trip, 'startdatum' | 'einddatum'>): TripStatus { ... } // ≤10 lines
export function getTripStatusColor(status: TripStatus): string { ... } // ≤12 lines
export function getTripStatusText(status: TripStatus): string { ... } // ≤12 lines
```

---

### lib/constants/branding.ts → src/lib/constants/branding.ts

**Violation:** `normalizeColor()` = 35 lines.

**Refactored structure:**

```typescript
interface RGB { r: number; g: number; b: number; }

function hexToRgb(hex: string): RGB | null { ... } // 8 lines
function rgbToHex(r: number, g: number, b: number): string { ... } // 3 lines
export function normalizeColor(color: string): string { ... } // ≤10 lines
export const DEFAULT_BRANDING = { ... }; // unchanged
```

---

### lib/flight-api.ts → src/lib/services/flight/ (split into 2 files)

**Violations:** 3 functions at 40–47 lines, repeated fetch logic, 6 console.errors.

**`src/lib/services/flight/aviation-stack-client.ts`:**

```typescript
function buildApiUrl(endpoint: string, params: Record<string, string>): string { ... } // 5 lines
async function fetchAviationStack<T>(url: string): Promise<T> { ... } // 8 lines (fetch + throw on error)
```

**`src/lib/services/flight/flight-api.ts`:**

```typescript
export interface FlightData { ... }
export interface AviationStackResponse { ... }

export async function getFlightByNumber(number: string): Promise<FlightData | null> { ... } // ≤12 lines
export async function searchFlightsByNumber(number: string): Promise<FlightData[]> { ... } // ≤12 lines
export async function getLiveFlightData(number: string): Promise<FlightData | null> { ... } // ≤12 lines
export async function getFlightWithFallback(number: string): Promise<FlightData | null> { ... } // ≤12 lines
```

Also: rename `NEXT_PUBLIC_AMADEUS_*` → `AMADEUS_*` env vars here.
Remove all `console.error` — let errors propagate.

---

### lib/automaticRoomAssignment.ts → src/lib/services/room-assignment/ (split into 3 files)

**Violations:** ~500+ lines, browser client used server-side, 6+ console.log, interfaces mixed with class.

**`src/lib/services/room-assignment/types.ts`:**

```typescript
export interface PilgrimForAssignment { ... }
export interface RoomDefinition { ... }
export interface BookingGroup { ... }
export interface AssignmentResult { ... }
```

**`src/lib/services/room-assignment/room-matcher.ts`:**
Pure matching logic functions. Each ≤15 lines. No side effects.

**`src/lib/services/room-assignment/room-assignment-service.ts`:**

```typescript
export class AutomaticRoomAssignmentService {
  // Each method ≤15 lines
  // Import getSupabaseAdmin() — NOT browser client
  // No console.log
}
```

---

### utils/template.utils.ts → src/lib/utils/ (split into 2 files)

**Violations:** 526 lines, 6 oversized functions (17–71 lines), excessive `console.log`.

**`src/lib/utils/date-utils.ts`:**

```typescript
export function formatDateDutch(date: string | Date): string { ... } // ≤12 lines
function parseFlightDates(flights: Flight[]): { start: Date; end: Date } { ... } // 6 lines
export function calculateNights(start: Date, end: Date): number { ... } // ≤12 lines
export function calculateDaysAndNights(trip: Trip): { days: number; nights: number } { ... } // ≤15 lines
export function calculateNightsByCity(trip: Trip): Record<string, number> { ... } // ≤15 lines
```

**`src/lib/utils/template-utils.ts`:**

```typescript
export function resolveTripTemplate(template: string, trip: Trip): string { ... } // ≤15 lines orchestrator
function getFlightsByType(flights: Flight[], type: FlightType): Flight[] { ... } // ≤12 lines
function generateFullFlightDetails(flights: Flight[]): string { ... } // ≤12 lines
function searchExtrasArray(extras: Extra[], name: string): Extra | null { ... } // ≤10 lines
function extractExtraPrice(extra: Extra): number { ... } // ≤8 lines
export function findExtraByName(extras: Extra[], name: string): number { ... } // ≤12 lines
```

Remove ALL `console.log` statements — zero remaining.

---

### hooks/useBookingAnalytics.ts → src/hooks/useBookingAnalytics.ts

**Violations:** 3 functions at 29–76 lines, 5 console.error/warn calls.

**Refactored structure:**

```typescript
function isMobileDevice(ua: string, width: number): boolean { ... } // 4 lines
function isTabletDevice(ua: string, width: number): boolean { ... } // 4 lines
function detectDeviceType(): DeviceType { ... } // ≤8 lines

function isDuplicateRoomEvent(tracked: Set<string>, roomType: string): boolean { ... } // 6 lines
function isDuplicateEvent(tracked: Set<string>, eventType: string): boolean { ... } // 6 lines
function buildEventPayload(type: EventType, sessionId: string, device: DeviceType, extras?: object): AnalyticsPayload { ... } // 8 lines
async function sendAnalyticsEvent(payload: AnalyticsPayload): Promise<void> { ... } // 8 lines
function initializeSession(): SessionData { ... } // 8 lines

export function useBookingAnalytics(tripId: string) {
  // useEffect calls initializeSession() ≤5 lines
  // trackEvent calls above functions ≤12 lines
}
```

Remove all `console.error`/`console.warn` — swallow silently or use a proper logger.

---

### components/booking/MobileBookingView.tsx → src/components/booking/ (split into 8 components)

**Violations:** 2321 lines — mega-component. Requires major decomposition.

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

**Rules per component:**

- No `any` types — define proper interfaces
- Max 3 props — use typed prop objects (`MobilePersonsStepProps`, etc.)
- No business logic — pure UI + event handlers
- Functions within component: ≤15 lines each

---

### components/booking/DesktopBookingView.tsx → src/components/booking/DesktopBookingView.tsx

**Violations:** 28 props destructured, `any` types for modalConfig, faq, paymentProviders, roomtypes, extras.

**Refactoring:**

```typescript
interface TripDataProps { trip: Trip; formattedStartDate: string; formattedEndDate: string; durationDays: number; }
interface BrandingProps { headerImageUrl: string | null; primaryColor: string; buttonColor: string; }
interface PricingProps { minPrice: number; formattedPrice: string; }
interface ContentProps { longInfo: string; faq: FaqItem[]; flights: Flight[]; accommodations: Accommodation[]; }
interface DesktopBookingViewProps { tripData: TripDataProps; branding: BrandingProps; pricing: PricingProps; content: ContentProps; ... }
```

Extract `FeaturesList` and `PricingCard` as sub-components (≤60 lines each).
Replace all `any` with types from `@/lib/types/`.

---

### components/ui/PilgrimImportModal.tsx → src/components/ui/PilgrimImportModal.tsx

**Violations:** `handleImport()` = 46 lines, `downloadTemplate()` = 21 lines, 4 `console.log`.

**Refactored handlers:**

```typescript
function validateImportFile(file: File): string | null { ... } // 5 lines → return error or null
async function uploadImportFile(file: File, tripId: string): Promise<ImportResult> { ... } // 8 lines
function handleImportSuccess(result: ImportResult): void { ... } // 5 lines
async function handleImport(): Promise<void> { ... } // ≤12 lines orchestrator

async function fetchTemplateBlob(): Promise<Blob> { ... } // 6 lines
function triggerBlobDownload(blob: Blob, filename: string): void { ... } // 6 lines
async function downloadTemplate(): Promise<void> { ... } // ≤8 lines
```

Remove all 4 `console.log` statements.

---

### components/ui/TripSettingsModal.tsx → src/components/ui/TripSettingsModal.tsx

**Violations:** `handleSave()` = 24 lines, 2 `console.error`.

**Refactored handlers:**

```typescript
async function persistTripSettings(settings: TripSettings): Promise<void> { ... } // 10 lines
function handleSaveSuccess(): void { ... } // 3 lines
function handleSaveError(error: unknown): void { ... } // 3 lines
async function handleSave(): Promise<void> { ... } // ≤10 lines orchestrator
```

---

### All Other components/ui/\*.tsx

Move as-is after running `pnpm lint` on each file. Fix any violations found.

---

### middleware.ts → src/middleware.ts

**Minor violations:** Hardcoded public paths list, SSR client recreated per-request (unavoidable in Next.js middleware), no RPC error handling.

**Improvements:**

```typescript
const PUBLIC_PATHS = ['/login', '/signup', '/book', '/pay', '/api/booking', '...'] as const;
function isPublicPath(pathname: string): boolean { ... } // ≤8 lines
function isInternalPath(pathname: string): boolean { ... } // ≤5 lines
export async function middleware(request: NextRequest): Promise<NextResponse> { ... } // ≤20 lines
```

Add error handling for RPC failure — default to allowing request through (fail-open for middleware).

---

### API Route Refactoring

All routes follow this standard pattern after refactoring:

```typescript
export async function POST(req: Request): Promise<NextResponse> {
  const body = await req.json();
  const validation = validateBody(schema, body);
  if (!validation.success) return validation.response;

  try {
    const result = await Service.method(validation.data);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return apiError('Operation failed', error, 500);
  }
}
```

**Target: 15–25 lines per route handler.**

---

#### app/api/booking/create/route.ts (481 lines → ~25 lines)

**New service: `src/lib/services/booking/booking-creation-service.ts`**

```typescript
async function validateTripAvailability(tripId: string): Promise<Trip> { ... } // 8 lines
async function enrichRoomPricing(selection: RoomSelection[], tripId: string): Promise<EnrichedRoom[]> { ... } // ≤15 lines
async function enrichExtrasPricing(extras: ExtraSelection[], orgId: string, tripId: string): Promise<EnrichedExtra[]> { ... } // ≤15 lines
async function createBookingRecord(data: EnrichedBookingData): Promise<BookingResult> { ... } // 10 lines
async function createCashBookingAlert(bookingId: string, orgId: string): Promise<void> { ... } // 8 lines

export class BookingCreationService {
  static async create(data: CreateBookingData): Promise<BookingResult> { ... } // ≤15 lines orchestrator
}
```

---

#### app/api/booking/[bookingId]/checkout/route.ts (228 lines → ~20 lines)

**New service: `src/lib/services/payment/checkout-service.ts`**

```typescript
async function validateBookingForCheckout(bookingId: string): Promise<Booking> { ... } // 8 lines
async function validateOrganizationStripe(orgId: string): Promise<Organisation> { ... } // 6 lines
function mapProviderToStripeMethod(provider: PaymentProvider): string[] { ... } // ≤10 lines
async function createStripeCheckoutSession(booking: Booking, org: Organisation, methods: string[]): Promise<string> { ... } // ≤15 lines

export class CheckoutService {
  static async initiate(bookingId: string, method: PaymentProvider): Promise<{ url: string }> { ... } // ≤15 lines
}
```

---

#### app/api/booking/save-draft/route.ts (71 lines → ~15 lines)

**New service: `src/lib/services/booking/draft-service.ts`**

```typescript
function mapRpcError(message: string): string { ... } // 8 lines
export async function saveDraft(token: string, pilgrims: PilgrimDraft[]): Promise<void> { ... } // ≤10 lines
```

---

#### app/api/booking/process-completion/route.ts (1029 lines → ~25 lines)

This route has 7 distinct responsibilities. Each becomes its own service:

| Service File                                                | Responsibility                    |
| ----------------------------------------------------------- | --------------------------------- |
| `src/lib/services/booking/completion-service.ts`            | RPC call orchestration            |
| `src/lib/services/pilgrim/pilgrim-creation-service.ts`      | Auth user + public user upsert    |
| `src/lib/services/storage/document-migration-service.ts`    | Draft→final storage move          |
| `src/lib/services/booking/completion-enrichment-service.ts` | Data transformation before RPC    |
| `src/lib/services/booking/completion-alert-service.ts`      | Alert creation logic              |
| `src/lib/services/document/document-check-service.ts`       | Passport/visa document validation |

Each service has functions ≤15 lines. The route becomes a 25-line orchestrator.

---

#### app/api/auth/create-user/route.ts (146 lines → ~15 lines)

**New service: `src/lib/services/auth/auth-user-service.ts`**

```typescript
async function findUserByEmail(email: string): Promise<AuthUser | null> { ... } // ≤15 lines (handles pagination)
export async function createAuthUserWithCheck(email: string, password?: string): Promise<AuthUser> { ... } // ≤15 lines
export async function deleteAuthUserByEmail(email: string): Promise<void> { ... } // ≤12 lines
```

This consolidates the duplicated pagination logic from `auth/create-user` and `booking/process-completion`.

---

#### app/api/auth/delete-user/route.ts (98 lines → ~15 lines)

Both DELETE and POST handlers use `deleteAuthUserByEmail()` from `auth-user-service.ts`. Deduplicate completely.

---

#### app/api/pilgrims/[id]/route.ts (306 lines → ~30 lines)

**New services:**

`src/lib/services/storage/file-path-extractor.ts` — **single source of truth** for URL-to-storage-path conversion (currently duplicated in 3 routes):

```typescript
export function extractStoragePath(publicUrl: string, bucket: string): string | null { ... } // ≤10 lines
```

`src/lib/services/storage/storage-cleanup-service.ts`:

```typescript
async function removeFromBucket(bucket: string, paths: string[]): Promise<void> { ... } // 8 lines
export async function cleanupPilgrimFiles(pilgrim: Pilgrim): Promise<void> { ... } // ≤15 lines
```

`src/lib/services/pilgrim/pilgrim-deletion-service.ts`:

```typescript
async function releaseRoomAssignment(pilgrimId: string): Promise<void> { ... } // 6 lines
async function deletePilgrimRecord(pilgrimId: string): Promise<void> { ... } // 5 lines
async function deletePublicUser(authId: string): Promise<void> { ... } // 5 lines
export async function deletePilgrimCascade(pilgrimId: string): Promise<void> { ... } // ≤12 lines orchestrator
```

---

#### app/api/trips/route.ts (284 lines → ~25 lines)

**New service: `src/lib/services/trip/trip-creation-service.ts`**

```typescript
async function checkTripCreationLimits(orgId: string): Promise<void> { ... } // ≤12 lines
async function initializeTripSettings(tripId: string): Promise<void> { ... } // ≤12 lines
async function createTripWithRetry(data: CreateTripData): Promise<Trip> { ... } // ≤12 lines
export class TripCreationService {
  static async create(data: CreateTripData): Promise<Trip> { ... } // ≤15 lines
}
```

---

#### app/api/admin/finance/route.ts (222 lines → ~20 lines)

**New service: `src/lib/services/finance/finance-report-service.ts`**

```typescript
async function fetchMonthlyOrganisations(): Promise<Organisation[]> { ... } // 8 lines
async function fetchSubscriptionData(orgIds: string[], month: number, year: number): Promise<SubscriptionData[]> { ... } // 8 lines
async function fetchBookingRevenue(orgIds: string[], month: number, year: number): Promise<BookingRevenue[]> { ... } // 8 lines
function buildFinanceReport(orgs: Organisation[], subs: SubscriptionData[], bookings: BookingRevenue[]): FinanceReport { ... } // ≤15 lines
export class FinanceReportService {
  static async getMonthlyReport(month: number, year: number): Promise<FinanceReport> { ... } // ≤12 lines
}
```

---

#### app/api/internal/send-booking-confirmation/route.ts (504 lines → ~20 lines)

Business logic extracted to:

- Branding → `src/lib/services/branding/branding-service.ts`
- Booking lines → `src/lib/services/booking/booking-lines-service.ts`
- Payment calculation → `src/lib/services/payment/payment-calculation-service.ts`
- Email → `src/lib/email/booking-confirmation.ts`

---

#### app/api/cron/daily-checks/route.ts (1076 lines → ~30 lines)

**New services in `src/lib/services/alerts/`:**

| Service File               | Lines | Responsibility              |
| -------------------------- | ----- | --------------------------- |
| `alert-service.ts`         | ~60   | Create + deduplicate alerts |
| `overdue-payment-check.ts` | ~50   | Check overdue bookings      |
| `visa-check.ts`            | ~50   | Check missing visa docs     |
| `passport-check.ts`        | ~50   | Check expiring passports    |
| `missing-guide-check.ts`   | ~50   | Check trips without guides  |
| `unpriced-room-check.ts`   | ~50   | Check unpriced room types   |

**Centralized helpers (eliminate duplication):**

- `src/lib/services/payment/payment-calculation-service.ts` — used in cron + send-booking-confirmation + process-completion
- `src/lib/utils/date-utils.ts` — already created in 5E; date range calculations used by cron

---

#### app/api/upload/\*.ts — All 12 Upload Routes (~20 lines each)

**New service: `src/lib/services/storage/file-upload-service.ts`**

```typescript
function validateFileType(file: File, allowed: string[]): void { ... } // 5 lines
function validateFileSize(file: File, maxMb: number): void { ... } // 3 lines
async function uploadWithReplacement(bucket: string, path: string, file: File, oldUrl?: string): Promise<string> { ... } // ≤15 lines
```

All 12 upload routes delegate to this service. `file-path-extractor.ts` handles old URL removal.

---

#### lib/actions/booking.ts → src/lib/actions/booking.ts

**Violation:** `resendBookingCompletionEmail()` = 63+ lines, inline Supabase, console.log.

After extraction to services, the action becomes:

```typescript
export async function resendBookingCompletionEmail(bookingId: string): Promise<void> {
  const branding = await getOrganizationBranding(bookingId);
  await sendBrandedBookingConfirmation(bookingId, branding);
  revalidatePath('/dashboard');
}
```

(≤12 lines)

---

#### lib/actions/branding.ts → src/lib/actions/branding.ts

**Violation:** `getOrganizationBranding()` = 69 lines, inline Supabase.

**New service: `src/lib/services/branding/branding-service.ts`**

```typescript
async function fetchOrganizationRecord(orgId: string): Promise<Organisation | null> { ... } // 8 lines
async function fetchBrandingSettings(orgId: string): Promise<BrandingSettings | null> { ... } // 8 lines
function mergeBrandingWithDefaults(org: Organisation | null, settings: BrandingSettings | null): BrandingResult { ... } // 8 lines
export async function getOrganizationBranding(orgId: string): Promise<BrandingResult> { ... } // ≤12 lines
```

Action becomes a thin wrapper (≤6 lines).

---

#### lib/actions/finance.ts → src/lib/actions/finance.ts

**Violation:** `updateInvoiceStatus()` = 112 lines.

**Refactored:**

```typescript
async function validateInvoicePermission(userId: string, invoiceId: string): Promise<void> { ... } // 10 lines
async function executeInvoiceUpdate(invoiceId: string, status: InvoiceStatus): Promise<void> { ... } // 8 lines
function revalidateInvoicePaths(invoiceId: string): void { ... } // 5 lines
export async function updateInvoiceStatus(invoiceId: string, status: InvoiceStatus): Promise<void> { ... } // ≤12 lines
```

---

#### lib/actions/guides.ts → src/lib/actions/guides.ts

**Violation:** `createGuide()` = 341 lines, 7 mixed concerns.

**New services in `src/lib/services/guide/`:**

```
guide-creation-orchestrator.ts:
  export async function createGuide(data: CreateGuideData): Promise<GuideCreationResult> {
    await checkOrganizerPermission(data.userId);
    const authUser = await findOrCreateAuthUser(data.email);
    const guide = await createGuideProfile(authUser.id, data);
    const branding = await getOrganizationBranding(data.orgId);
    await sendGuideActivationEmail(guide, branding);
    return { success: true, guide };
  }
  // ≤20 lines total

auth-user-finder.ts   — pagination + search (uses auth-user-service.ts)
guide-profile-creator.ts — DB insert ≤15 lines
guide-email-handler.ts   — email trigger ≤10 lines
```

Action becomes: parse formData → call orchestrator → revalidatePath → return (≤15 lines).

---

#### lib/actions/invoice.ts → src/lib/actions/invoice.ts

**Violations:** 3 functions at 84–144 lines, 107-line helper, `any` types.

**New services in `src/lib/services/invoice/`:**

```
invoice-service.ts:
  fetchInvoiceData(bookingId) — 8 lines
  fetchPilgrimsForInvoice(bookingId) — 8 lines
  generateInvoiceLines(pilgrims, trip) — ≤12 lines orchestrator
  emailInvoiceToCustomer(bookingId) — ≤15 lines

invoice-line-generator.ts:
  groupPilgrimsByRoom(pilgrims) — ≤15 lines
  buildRoomLine(room, pilgrims) — ≤12 lines
  buildExtrasLines(pilgrims) — ≤12 lines
```

Add `InvoiceLine` and `InvoiceGroup` interfaces. Remove all `any` types.

---

#### lib/actions/pilgrims.ts → src/lib/actions/pilgrims.ts

**Violations:** `resetPilgrimPassword()` = 103 lines, `updatePilgrimDocumentStatus()` = 37 lines.

**Refactored:**

```typescript
// reset password
async function fetchPilgrimAuthId(pilgrimId: string): Promise<string> { ... } // 6 lines
async function generatePasswordResetToken(email: string): Promise<string> { ... } // 6 lines
async function sendPasswordResetEmail(email: string, branding: BrandingResult): Promise<void> { ... } // 6 lines
export async function resetPilgrimPassword(pilgrimId: string): Promise<void> { ... } // ≤12 lines

// document status
async function updateDocumentRecord(docId: string, status: string): Promise<void> { ... } // 8 lines
export async function updatePilgrimDocumentStatus(docId: string, status: string): Promise<void> { ... } // ≤10 lines
```

---

#### lib/actions/validate-discount.ts → src/lib/actions/validate-discount.ts

**Violation:** `validateDiscountCode()` = 201 lines.

**New services in `src/lib/services/discount/`:**

```
discount-validation-orchestrator.ts:
  export async function validateDiscountCode(code, tripId, amount): Promise<ValidateDiscountResult> {
    const discount = await fetchDiscountCode(code);
    if (!discount) return { valid: false, reason: 'not_found' };
    validateDiscountActive(discount);
    validateDiscountDate(discount);
    validateDiscountUsage(discount);
    validateDiscountTrip(discount, tripId);
    return calculateDiscountResult(discount, amount);
  }
  // ≤20 lines

discount-code-loader.ts          — DB fetch ≤8 lines
discount-calculator.ts           — final calculation ≤15 lines
discount-validators/
  active-validator.ts             — ≤8 lines
  date-validator.ts               — ≤10 lines (includes getDateString helper)
  usage-validator.ts              — ≤8 lines
  trip-validator.ts               — ≤8 lines
```

---

## Sub-phase 5F — Types Split + CI Enforcement

### 5F.1 Split lib/types.ts into Domain Type Files

**`src/lib/types/organization.types.ts`:** `Organisatie`, `Organisator`, `OrganisatieSettings`, `OrganisatieFormData`, `OrganisatorFormData`

**`src/lib/types/user.types.ts`:** `User`, `UserWithOrganisatie`, `UserOrganisation`, `Guide`, `GuideFormData`

**`src/lib/types/trip.types.ts`:** `Trip`, `TripSettings`, `TripSchedule`, `TripActivity`

**`src/lib/types/pilgrim.types.ts`:** `Pilgrim`, `PilgrimDocument`, `RoomAssignment`, `BookingPilgrim`

**`src/lib/types/booking.types.ts`:** `Booking`, `BookingExtra`, `BookingNote`, `BookingPayment`

**`src/lib/types/subscription.types.ts`:** `SubscriptionPlan`, `OrganizationSubscription`

**`src/lib/types/index.ts`:** Re-exports all above (backward compat — all existing `from '@/lib/types'` imports continue working).

**Commits:**

```
refactor: split types.ts into domain type files
refactor: add types/index.ts for backward compatibility
```

### 5F.2 CI Enforcement

**`eslint.config.mjs`:**

```diff
- 'project-structure/folder-structure': ['warn', folderStructureConfig],
+ 'project-structure/folder-structure': ['error', folderStructureConfig],
```

**`folderStructure.mjs`:**
Add `structureRoot: 'src'`. Update all structure entries to reflect the new `src/lib/`, `src/components/`, `src/hooks/`, `src/emails/` paths.

**`.github/workflows/ci-pr.yml`:**

```diff
 - name: Lint
   run: pnpm lint
-  continue-on-error: true
 - name: Format check
   run: pnpm format:check
-  continue-on-error: true
 - name: Folder structure check
-  run: pnpm check:folders
-  continue-on-error: true
+  run: pnpm check:folders --strict
```

**Commits:**

```
refactor: split lib/types.ts into domain type files
ci: promote eslint-plugin-project-structure from warn to error
ci: enable --strict mode for check-folder-limits in CI pipeline
ci: remove continue-on-error from lint and format CI steps
```

---

## Verification Checklist

### After Each Sub-phase

```bash
pnpm build         # zero type errors, zero build errors
pnpm lint          # zero warnings (--max-warnings 0)
pnpm format:check  # all files formatted
pnpm check:folders # all folder limits and naming conventions met
pnpm test          # all tests pass
```

Deploy: `develop` → smoke test on `test.rihlaah.nl` → PR to `main` → smoke test on `staging.rihlaah.nl`.

### After All Sub-phases

- [ ] `lib/database.ts` is gone (replaced by `src/lib/repositories/`)
- [ ] `lib/email.ts` is gone (replaced by `src/lib/email/`)
- [ ] All Supabase admin clients use `getSupabaseAdmin()` singleton
- [ ] No `console.log` anywhere in `src/` (only `console.error` in catch blocks)
- [ ] All high-traffic routes validate with Zod
- [ ] Booking and payment routes use service layer
- [ ] `pnpm lint` passes with `project-structure/folder-structure` at `error` level
- [ ] `pnpm check:folders --strict` passes
- [ ] `ci-pr.yml` has no `continue-on-error: true` on lint/format/folder steps
- [ ] Manual smoke test: Login → Dashboard → Create booking → Payment → Email received → Cancel

---

## New Directory Structure (Final State)

```
src/
├── app/                          # Next.js App Router (unchanged structure internally)
├── components/
│   ├── booking/
│   │   ├── MobileBookingView.tsx
│   │   ├── DesktopBookingView.tsx
│   │   ├── TemplateVariableToolbar.tsx
│   │   └── mobile/               # MobileBookingHeader, MobilePersonsStep, etc.
│   ├── pilgrim/
│   ├── public/
│   └── ui/                       # All reusable UI components
├── emails/                       # React Email templates (unchanged)
├── hooks/
│   └── useBookingAnalytics.ts
├── lib/
│   ├── actions/                  # Next.js Server Actions (thin wrappers)
│   ├── auth/                     # Auth utilities (auth.ts, auth-admin.ts, user-data.ts, session.ts, role-router.ts)
│   ├── constants/                # Static data (branding, countries, nationalities, medical-conditions, airports)
│   ├── email/                    # Email service modules (11 files)
│   ├── helpers/                  # Pure utilities (api-error, api-validation, rate-limit, role-utils, trip-utils, utils)
│   ├── repositories/             # Data access layer (11 domain files + index)
│   ├── services/
│   │   ├── alerts/               # Alert creation + 5 check services
│   │   ├── auth/                 # AuthUserService
│   │   ├── booking/              # BookingCreationService, CompletionService, DraftService, etc.
│   │   ├── branding/             # BrandingService
│   │   ├── discount/             # DiscountValidationOrchestrator + validators/
│   │   ├── document/             # DocumentCheckService
│   │   ├── finance/              # FinanceReportService
│   │   ├── flight/               # AviationStackClient, FlightApi
│   │   ├── guide/                # GuideCreationOrchestrator + sub-services
│   │   ├── invoice/              # InvoiceService, InvoiceLineGenerator
│   │   ├── payment/              # CheckoutService, PaymentCalculationService
│   │   ├── pilgrim/              # PilgrimCreationService, PilgrimDeletionService
│   │   ├── room-assignment/      # AutomaticRoomAssignmentService + types
│   │   ├── storage/              # FilePathExtractor, StorageCleanup, DocumentMigration, FileUpload
│   │   └── trip/                 # TripCreationService
│   ├── storage/                  # Client-side storage (role-storage, organisation-storage)
│   ├── supabase/                 # Client singletons (admin, browser, server, index)
│   ├── types/                    # Domain type files (7 files + index)
│   ├── utils/                    # Utility functions (date-utils, template-utils, public-page-defaults, booking-transport-utils)
│   └── validations/              # Zod schemas (6 domain files + index)
└── middleware.ts
```
