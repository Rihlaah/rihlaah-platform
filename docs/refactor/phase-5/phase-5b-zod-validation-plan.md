# Phase 5B — Zod Validation Schemas Implementation Plan

> **Status:** PLANNED
> **Depends on:** Phase 5A (src/ migration, path aliases)
> **Risk:** LOW — additive changes, no existing behavior modified until route integration

---

## Context

The Rihlaah platform has 64+ API routes that validate request data with ad-hoc inline `if (!field)` checks. Only one file (`lib/actions/organizer/discount-codes.ts`) uses Zod. Phase 5B centralizes validation with Zod schemas, creates a `validateBody()` helper, and applies schemas to all high-traffic API routes. The `src/lib/validations/` directory exists but is empty.

**Goal:** Replace inline validation with type-safe Zod schemas shared between backend and frontend, following the Phase 5B spec while matching actual API request bodies.

---

## Forms Identified

### Authentication Forms

| Form            | File                                  | Data                     | API Endpoint           |
| --------------- | ------------------------------------- | ------------------------ | ---------------------- |
| Login           | `app/(auth)/login/page.tsx`           | email, password          | Supabase Auth direct   |
| Signup          | `app/(auth)/signup/page.tsx`          | email, password, confirm | Supabase Auth direct   |
| Forgot Password | `app/(auth)/forgot-password/page.tsx` | email                    | Supabase Edge Function |
| Reset Password  | `app/(auth)/reset-password/page.tsx`  | password, confirm        | Supabase Auth direct   |

### Public Booking Forms

| Form             | File                                                        | Data                                       | API Endpoint                         |
| ---------------- | ----------------------------------------------------------- | ------------------------------------------ | ------------------------------------ |
| Booking Flow     | `app/(public)/book/[orgSlug]/[tripSlug]/BookingContent.tsx` | pilgrims, rooms, extras, discount, payment | POST /api/booking/create             |
| Persons Section  | `app/(public)/book/.../PersonsSection.tsx`                  | pilgrim count, room types                  | nested in booking                    |
| Room Selection   | `app/(public)/book/.../RoomSelectionSection.tsx`            | room quantities                            | nested in booking                    |
| Extras Selection | `app/(public)/book/.../ExtrasSection.tsx`                   | extra add-ons                              | nested in booking                    |
| Complete Profile | `app/booking/complete-profile/CompleteProfileForm.tsx`      | 25+ pilgrim fields per person              | POST /api/booking/process-completion |
| Payment          | `app/(public)/pay/[id]/PaymentClient.tsx`                   | click-to-pay (no form fields)              | Supabase Edge Function               |

### Dashboard — Admin Forms

| Form                 | File                                              | Data                                             | API Endpoint          |
| -------------------- | ------------------------------------------------- | ------------------------------------------------ | --------------------- |
| Create Organisation  | `app/dashboard/admin/organisaties/nieuw/page.tsx` | org info, contact, billing, subscription, admins | Service layer         |
| Manage Users         | `app/dashboard/admin/gebruikers/page.tsx`         | user CRUD                                        | PATCH /api/users/[id] |
| Manage Subscriptions | `app/dashboard/admin/abonnementen/page.tsx`       | plan CRUD                                        | Service layer         |

### Dashboard — Organizer Forms

| Form            | File                                                   | Data                                                      | API Endpoint                            |
| --------------- | ------------------------------------------------------ | --------------------------------------------------------- | --------------------------------------- |
| Create Guide    | `app/dashboard/organisator/begeleiders/nieuw/page.tsx` | personal, contact, emergency, travel docs, medical, photo | Server Action + upload                  |
| Create Pilgrim  | `app/dashboard/organisator/pelgrims/nieuw/page.tsx`    | personal, contact, emergency, travel docs, medical        | Server Action + upload                  |
| Create Trip     | `app/dashboard/organisator/reizen/nieuw/page.tsx`      | multi-step: basic, cities, flights, transport             | POST /api/trips                         |
| Discount Codes  | `components/DiscountCodeModal.tsx`                     | code, type, value, scope, trips, dates                    | Server Action (Zod exists)              |
| Org Settings    | `app/dashboard/organisator/mijn-organisatie/page.tsx`  | org data, Stripe Connect                                  | Service layer                           |
| Booking Notes   | `components/ui/BookingNoteCreateModal.tsx`             | note_text, attachments                                    | POST /api/organizer/bookings/[id]/notes |
| Import Pilgrims | `app/dashboard/organisator/pelgrims/`                  | Excel file upload                                         | POST /api/import/pilgrims               |

---

## Files to Create

### 1. `src/lib/helpers/api-validation.ts` — validateBody helper

Wraps `request.json()` + `schema.safeParse()`. Returns discriminated union:

- `{ success: true, data: T }` on valid input
- `{ success: false, response: NextResponse }` on invalid input (400 with `{ error, details }`)

Depends on existing `apiError()` from `@/lib/helpers/api-error`.

```typescript
import { z } from 'zod';
import { NextResponse } from 'next/server';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';

type ValidationSuccess<T> = { success: true; data: T };
type ValidationFailure = { success: false; response: NextResponse };
type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function validateBody<T extends z.ZodType>(
  schema: T,
  body: unknown,
): ValidationResult<z.infer<T>> {
  const result = schema.safeParse(body);
  if (!result.success) {
    return {
      success: false,
      response: NextResponse.json(
        { error: API_ERRORS.VALIDATION, details: result.error.flatten().fieldErrors },
        { status: 400 },
      ),
    };
  }
  return { success: true, data: result.data };
}

export function validateQueryParams<T extends z.ZodType>(
  schema: T,
  params: unknown,
): ValidationResult<z.infer<T>> {
  return validateBody(schema, params);
}
```

### 2. `src/lib/validations/common.schema.ts` — Shared atoms

| Schema              | Definition                                                  | Reused By                            |
| ------------------- | ----------------------------------------------------------- | ------------------------------------ |
| `emailSchema`       | `z.string().email().transform(s => s.trim().toLowerCase())` | auth, booking, pilgrim, organization |
| `uuidSchema`        | `z.string().uuid()`                                         | booking, trip, pilgrim               |
| `dutchNameSchema`   | `z.string().min(1).max(100)`                                | auth, pilgrim, organization          |
| `phoneSchema`       | `z.string().max(20).optional()`                             | pilgrim, guide                       |
| `dutchStatusSchema` | `z.enum(['actief', 'inactief', 'pending'])`                 | organization, user                   |
| `dateStringSchema`  | `z.string().regex(/^\d{4}-\d{2}-\d{2}$/)`                   | pilgrim, trip                        |

### 3. `src/lib/validations/auth.schema.ts`

| Schema                        | Route                          | Fields                                                        |
| ----------------------------- | ------------------------------ | ------------------------------------------------------------- |
| `createUserSchema`            | POST /api/auth/create-user     | `{ email, password? }`                                        |
| `createAdminSchema`           | POST /api/auth/create-admin    | `{ email, password, voornaam?, achternaam? }`                 |
| `deleteUserSchema`            | DELETE /api/auth/delete-user   | `{ email }`                                                   |
| `deleteUserByIdOrEmailSchema` | POST /api/auth/delete-user     | `{ userId?, email? }` with `.refine()` requiring at least one |
| `forgotPasswordSchema`        | POST /api/auth/forgot-password | `{ email }`                                                   |

### 4. `src/lib/validations/booking.schema.ts`

| Schema                      | Route                           | Notes                                                                                                                                                                                       |
| --------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mainBookerSchema`          | nested in createBooking         | Accepts both Dutch (`voornaam`, `emailadres`) and English (`first_name`, `email`) field names with `.refine()`                                                                              |
| `roomSelectionItemSchema`   | nested                          | `{ room_type_count_id, quantity, occupancy?, room_type_label? }`                                                                                                                            |
| `extrasSelectionItemSchema` | nested                          | `{ extra_code?, name?, code?, quantity }`                                                                                                                                                   |
| `createBookingSchema`       | POST /api/booking/create        | `{ trip_id, organisation_id, main_booker, room_selection, extras_selection?, calculated_amounts, payment_method, payment_provider?, pilgrims_count?, discount_code_id?, discount_amount? }` |
| `saveDraftSchema`           | POST /api/booking/save-draft    | `{ token, pilgrims[] }`                                                                                                                                                                     |
| `checkoutSchema`            | POST /api/booking/[id]/checkout | `{ payment_method? }`                                                                                                                                                                       |

### 5. `src/lib/validations/pilgrim.schema.ts`

| Schema                | Route                    | Notes                                                                      |
| --------------------- | ------------------------ | -------------------------------------------------------------------------- |
| `updatePilgrimSchema` | PATCH /api/pilgrims/[id] | All pilgrim fields optional, `.passthrough()`, email deliberately excluded |

### 6. `src/lib/validations/trip.schema.ts`

| Schema               | Route           | Notes                                                                                                 |
| -------------------- | --------------- | ----------------------------------------------------------------------------------------------------- |
| `tripFormDataSchema` | nested          | `{ reisnaam, reiscode, aantal_dagen, startdatum, einddatum, status?, beschrijving?, begeleider_id? }` |
| `createTripSchema`   | POST /api/trips | `{ organisatieId, formData }`                                                                         |

### 7. `src/lib/validations/organization.schema.ts`

| Schema              | Route                                   | Notes                                         |
| ------------------- | --------------------------------------- | --------------------------------------------- |
| `updateUserSchema`  | PATCH /api/users/[id]                   | `{ voornaam?, achternaam?, status?, email? }` |
| `bookingNoteSchema` | POST /api/organizer/bookings/[id]/notes | `{ note_text, attachments? }`                 |

### 8. `src/lib/validations/index.ts` — Barrel re-export

Re-exports all schemas and inferred types from all schema files.

---

## Files to Modify (Apply schemas to API routes)

| Route File                                              | Schema                                             | Current Validation                                               |
| ------------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| `app/api/auth/create-user/route.ts`                     | `createUserSchema`                                 | `if (!email)`                                                    |
| `app/api/auth/create-admin/route.ts`                    | `createAdminSchema`                                | `if (!email \|\| !password)`                                     |
| `app/api/auth/delete-user/route.ts`                     | `deleteUserSchema` / `deleteUserByIdOrEmailSchema` | `if (!email)` / `if (!userId && !email)`                         |
| `app/api/auth/forgot-password/route.ts`                 | `forgotPasswordSchema`                             | `if (!email)`                                                    |
| `app/api/booking/create/route.ts`                       | `createBookingSchema`                              | `if (!trip_id \|\| !organisation_id \|\| !main_booker \|\| ...)` |
| `app/api/booking/save-draft/route.ts`                   | `saveDraftSchema`                                  | `if (!token \|\| typeof token !== 'string')`                     |
| `app/api/booking/[bookingId]/checkout/route.ts`         | `checkoutSchema`                                   | `if (!bookingId)`                                                |
| `app/api/trips/route.ts`                                | `createTripSchema`                                 | Bearer token + role check + inline field checks                  |
| `app/api/pilgrims/[id]/route.ts`                        | `updatePilgrimSchema`                              | email field removal                                              |
| `app/api/users/[id]/route.ts`                           | `updateUserSchema`                                 | minimal inline checks                                            |
| `app/api/organizer/bookings/[bookingId]/notes/route.ts` | `bookingNoteSchema`                                | `if (!bookingId)`                                                |

---

## Integration Pattern

**Before (current inline validation):**

```typescript
const { email, password } = await request.json();
if (!email || !password) {
  return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
}
```

**After (Zod schema validation):**

```typescript
import { validateBody } from '@/lib/helpers/api-validation';
import { createAdminSchema } from '@/lib/validations';

const body = await request.json();
const validation = validateBody(createAdminSchema, body);
if (!validation.success) return validation.response;
const { email, password } = validation.data;
```

**Key constraints:**

- Error response shape stays `{ error: string }` at 400 — no frontend breakage
- Database-level validation (UUID existence, ownership) stays in route handlers
- Rate limiting and auth checks remain untouched
- `booking/create` keeps its `transformedMainBooker` logic after schema validation

---

## Frontend Sharing

Each schema exports its inferred type for frontend consumption:

```typescript
export const createBookingSchema = z.object({ ... });
export type CreateBookingInput = z.infer<typeof createBookingSchema>;
```

Frontend can:

1. Import types for form state typing: `import type { CreateBookingInput } from '@/lib/validations'`
2. Import schemas for client-side pre-validation: `import { createBookingSchema } from '@/lib/validations'`

No separate client schemas needed — Zod is tree-shakeable and `@/lib/validations` resolves via the `@/*` → `./src/*` path alias.

---

## Commit Plan

Following feature-development rules (small, single-responsibility commits):

| #   | Commit Message                                                      | Files                                                                         |
| --- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | `feat: add validateBody helper for API request validation`          | `src/lib/helpers/api-validation.ts`                                           |
| 2   | `feat: add common validation schema atoms`                          | `src/lib/validations/common.schema.ts`                                        |
| 3   | `feat: add auth validation schemas`                                 | `src/lib/validations/auth.schema.ts`                                          |
| 4   | `feat: add booking validation schemas`                              | `src/lib/validations/booking.schema.ts`                                       |
| 5   | `feat: add pilgrim and trip validation schemas`                     | `src/lib/validations/pilgrim.schema.ts`, `src/lib/validations/trip.schema.ts` |
| 6   | `feat: add organization and user validation schemas`                | `src/lib/validations/organization.schema.ts`                                  |
| 7   | `feat: add validation schemas barrel export`                        | `src/lib/validations/index.ts`                                                |
| 8   | `refactor: use Zod validation in auth API routes`                   | 4 auth route files                                                            |
| 9   | `refactor: use Zod validation in booking create route`              | `app/api/booking/create/route.ts`                                             |
| 10  | `refactor: use Zod validation in booking draft and checkout routes` | 2 booking route files                                                         |
| 11  | `refactor: use Zod validation in trips route`                       | `app/api/trips/route.ts`                                                      |
| 12  | `refactor: use Zod validation in pilgrim and user routes`           | 2 route files                                                                 |
| 13  | `refactor: use Zod validation in booking notes route`               | 1 route file                                                                  |

---

## Out of Scope (Future Work)

- Upload endpoints (FormData, not JSON — different validation pattern)
- Import pilgrims endpoint (FormData + Excel parsing)
- Internal/cron routes (ADMIN_SECRET/CRON_SECRET auth)
- Moving `DiscountCodeFormSchema` from `lib/actions/organizer/discount-codes.ts` to shared validations
- Complete profile form validation (89KB complex form — separate ticket)
- GET-only and DELETE-only routes with no request body

---

## Assumptions

1. Schemas match **actual** API request bodies, not the simplified examples in the Phase 5B refactor doc
2. `booking/create` main_booker schema accepts both Dutch and English field names (frontend sends Dutch)
3. The existing `DiscountCodeFormSchema` stays in its current location
4. Error response format remains `{ error: string }` — no breaking changes for frontend consumers
5. Zod `import { z } from 'zod'` uses the v3-compatible API (Zod 4 default)

---

## How to Test

### Expected Error Response Format

All validation errors return HTTP 400 with this shape:

```json
{
  "error": "Invalid request data",
  "details": {
    "email": ["Ongeldig e-mailadres"],
    "password": ["String must contain at least 8 character(s)"]
  }
}
```

### 1. Auth Routes

**Create user** — POST `/api/auth/create-user`

```bash
# Valid request
curl -X POST http://localhost:3000/api/auth/create-user \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com", "password": "securepass123"}'

# Invalid — missing email (expect 400 with details)
curl -X POST http://localhost:3000/api/auth/create-user \
  -H "Content-Type: application/json" \
  -d '{"password": "securepass123"}'

# Invalid — bad email format
curl -X POST http://localhost:3000/api/auth/create-user \
  -H "Content-Type: application/json" \
  -d '{"email": "not-an-email"}'
```

**Create admin** — POST `/api/auth/create-admin`

```bash
# Invalid — password too short (expect 400)
curl -X POST http://localhost:3000/api/auth/create-admin \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@example.com", "password": "short"}'
```

**Delete user** — POST `/api/auth/delete-user`

```bash
# Invalid — neither userId nor email (expect 400)
curl -X POST http://localhost:3000/api/auth/delete-user \
  -H "Content-Type: application/json" \
  -d '{}'
```

**Forgot password** — POST `/api/auth/forgot-password`

```bash
# Invalid — empty body (expect 400)
curl -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{}'
```

### 2. Booking Routes

**Create booking** — POST `/api/booking/create`

```bash
# Invalid — missing required fields (expect 400 with field-level details)
curl -X POST http://localhost:3000/api/booking/create \
  -H "Content-Type: application/json" \
  -d '{"trip_id": "not-a-uuid"}'

# Invalid — bad room_selection type (expect 400)
curl -X POST http://localhost:3000/api/booking/create \
  -H "Content-Type: application/json" \
  -d '{"trip_id": "550e8400-e29b-41d4-a716-446655440000", "organisation_id": "550e8400-e29b-41d4-a716-446655440000", "main_booker": {}, "room_selection": "not-an-array", "calculated_amounts": {}, "payment_method": "ideal"}'
```

**Save draft** — POST `/api/booking/save-draft`

```bash
# Invalid — missing token (expect 400)
curl -X POST http://localhost:3000/api/booking/save-draft \
  -H "Content-Type: application/json" \
  -d '{"pilgrims": []}'
```

**Checkout** — POST `/api/booking/{id}/checkout`

```bash
# Invalid — bad payment_method enum value (expect 400)
curl -X POST http://localhost:3000/api/booking/test-id/checkout \
  -H "Content-Type: application/json" \
  -d '{"payment_method": "bitcoin"}'
```

### 3. Trip Routes

**Create trip** — POST `/api/trips` (requires Bearer token)

```bash
# Invalid — missing formData (expect 400)
curl -X POST http://localhost:3000/api/trips \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <token>" \
  -d '{"organisatieId": "550e8400-e29b-41d4-a716-446655440000"}'
```

### 4. Pilgrim & User Routes

**Update pilgrim** — PATCH `/api/pilgrims/{id}`

```bash
# Valid — partial update (all fields optional)
curl -X PATCH http://localhost:3000/api/pilgrims/test-id \
  -H "Content-Type: application/json" \
  -d '{"voornaam": "Jan"}'
```

**Update user** — PATCH `/api/users/{id}`

```bash
# Invalid — status not in allowed enum (expect 400)
curl -X PATCH http://localhost:3000/api/users/test-id \
  -H "Content-Type: application/json" \
  -d '{"status": "deleted"}'
```

### 5. Booking Notes

**Create note** — POST `/api/organizer/bookings/{id}/notes`

```bash
# Invalid — missing note_text (expect 400)
curl -X POST http://localhost:3000/api/organizer/bookings/test-id/notes \
  -H "Content-Type: application/json" \
  -d '{}'
```

### End-to-End Smoke Tests (via browser)

1. **Booking flow** — go to a public trip page, complete the booking wizard, submit. Verify booking is created.
2. **Admin create user** — log in as admin, create a new user via user management. Verify success.
3. **Create trip** — log in as organizer, create a new trip via the dashboard. Verify it appears.
4. **Update pilgrim** — edit a pilgrim's profile from the dashboard. Verify changes persist.
5. **Booking notes** — open a booking detail, add a note. Verify it appears.

---

## Verification

The following checks must pass for all new/modified files:

```bash
pnpm lint              # eslint . --max-warnings 0 (new code must be warning-free)
pnpm build             # next build --turbopack (new code must compile)
pnpm check:folders     # Folder size limits (new files respect limits)
pnpm check:structure   # Project structure rules (new files in correct locations)
```
