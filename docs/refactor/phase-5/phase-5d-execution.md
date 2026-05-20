# Phase 5D — Execution Plan: Split email.ts into Modules

> **Status:** COMPLETED
> **Branch:** `refactor/phase-5d-split-email`
> **Base:** `refactor/phase-5a-src-migration`
> **Spec:** `docs/refactor/phase-5-refactor.md` — Sub-phase 5D

---

## Goal

Split `lib/email.ts` (1017 lines, 14 exported functions) into focused single-responsibility modules under `src/lib/email/`.

Each module handles one email type. A shared `client.ts` provides the Resend singleton and database logging helper. An `index.ts` re-exports everything so existing callers (`import { ... } from '@/lib/email'`) need zero changes.

---

## Validation Command

Run after every commit. **Only errors/warnings in new or modified files matter** — pre-existing issues in unrelated files can be ignored.

```bash
pnpm build && pnpm lint && pnpm check:folders && pnpm check:structure
```

Focused check for just our files:

```bash
npx eslint src/lib/email/ --max-warnings 0
```

---

## Target Structure

```
src/lib/email/
  client.ts                  # Resend singleton + logEmailToDB helper
  booking-confirmation.ts    # sendBookingConfirmation (legacy) + sendBrandedBookingConfirmation
  booking-cancellation.ts    # sendBrandedBookingCancellationEmail
  account-activation.ts      # sendBrandedActivationEmail + sendActivationEmail (legacy)
  password-reset.ts          # sendBrandedPasswordResetEmail + sendPasswordResetEmail (legacy)
  invoice.ts                 # sendBrandedInvoiceEmail + sendInvoiceEmail (legacy)
  payment-receipt.ts         # sendBrandedPaymentReceipt
  payment-reminder.ts        # sendBrandedPaymentReminder
  profile-reminder.ts        # sendBrandedProfileReminder
  guide-activation.ts        # sendBrandedGuideActivationEmail
  guide-added.ts             # sendBrandedGuideAddedEmail
  index.ts                   # Re-exports all public functions
```

---

## Design Decisions

1. **Use `getSupabaseAdmin()` singleton** from `@/lib/supabase/admin` in `client.ts` — replaces the inline `createClient` call in the original file, matching project convention
2. **Each module has `'use server'` directive** — required since these are used from server actions and API routes
3. **Each module imports `resend` and `logEmailToDB` from `./client`** — single source for Resend instance and logging
4. **Legacy functions preserved** — `sendInvoiceEmail` is still actively called from `lib/actions/invoice.ts`. The other 3 legacy functions (`sendBookingConfirmation`, `sendActivationEmail`, `sendPasswordResetEmail`) are exported but appear unused; they stay for now and are flagged for follow-up deletion
5. **No caller changes needed** — `@/*` resolves `src/` first (tsconfig: `["./src/*", "./*"]`), so `src/lib/email/index.ts` takes precedence over `lib/email.ts`

---

## Callers (unchanged — import via `@/lib/email`)

| File                                                  | Functions imported                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------- |
| `lib/actions/booking.ts`                              | `sendBrandedBookingCancellationEmail`, `sendBrandedPaymentReminder` |
| `lib/actions/guides.ts`                               | `sendBrandedGuideActivationEmail`, `sendBrandedGuideAddedEmail`     |
| `lib/actions/invoice.ts`                              | `sendBrandedInvoiceEmail`, `sendInvoiceEmail`                       |
| `lib/actions/pilgrims.ts`                             | `sendBrandedPasswordResetEmail`                                     |
| `app/api/internal/send-booking-confirmation/route.ts` | `sendBrandedBookingConfirmation`                                    |
| `app/api/internal/send-payment-receipt/route.ts`      | `sendBrandedPaymentReceipt`                                         |
| `app/api/internal/send-payment-reminder/route.ts`     | `sendBrandedPaymentReminder`                                        |
| `app/api/internal/send-profile-reminder/route.ts`     | `sendBrandedProfileReminder`                                        |
| `app/api/cron/update-pilgrim-status/route.ts`         | `sendBrandedActivationEmail`                                        |
| `app/api/booking/process-completion/route.ts`         | `sendBrandedActivationEmail`                                        |
| `app/api/auth/forgot-password/route.ts`               | `sendBrandedPasswordResetEmail`                                     |
| `app/api/auth/send-organizer-activation/route.ts`     | `sendBrandedActivationEmail`                                        |

---

## Commit Sequence

### Commit 1 — `refactor: create email/client.ts with Resend singleton`

**Create** `src/lib/email/client.ts`:

- Resend singleton (`resend`)
- `logEmailToDB()` helper — uses `getSupabaseAdmin()` from `@/lib/supabase/admin`

**Delete** `src/lib/email/.keep`

---

### Commit 2 — `refactor: extract booking-confirmation.ts from email.ts`

**Create** `src/lib/email/booking-confirmation.ts`:

- `SendConfirmationParams` interface
- `sendBookingConfirmation` (legacy)
- `SendBrandedBookingConfirmationParams` interface
- `sendBrandedBookingConfirmation`

---

### Commit 3 — `refactor: extract booking-cancellation.ts from email.ts`

**Create** `src/lib/email/booking-cancellation.ts`:

- `SendBrandedBookingCancellationEmailParams` interface
- `sendBrandedBookingCancellationEmail`

---

### Commit 4 — `refactor: extract account-activation.ts from email.ts`

**Create** `src/lib/email/account-activation.ts`:

- `SendBrandedActivationEmailParams` interface + `sendBrandedActivationEmail`
- `SendActivationEmailParams` interface + `sendActivationEmail` (legacy)

---

### Commit 5 — `refactor: extract password-reset.ts from email.ts`

**Create** `src/lib/email/password-reset.ts`:

- `SendBrandedPasswordResetEmailParams` interface + `sendBrandedPasswordResetEmail`
- `SendPasswordResetEmailParams` interface + `sendPasswordResetEmail` (legacy)

---

### Commit 6 — `refactor: extract invoice.ts from email.ts`

**Create** `src/lib/email/invoice.ts`:

- `SendInvoiceEmailParams` interface + `sendInvoiceEmail` (legacy, actively used)
- `SendBrandedInvoiceEmailParams` interface + `sendBrandedInvoiceEmail`

---

### Commit 7 — `refactor: extract payment-receipt.ts from email.ts`

**Create** `src/lib/email/payment-receipt.ts`:

- `SendBrandedPaymentReceiptParams` interface + `sendBrandedPaymentReceipt`

---

### Commit 8 — `refactor: extract payment-reminder.ts from email.ts`

**Create** `src/lib/email/payment-reminder.ts`:

- `SendBrandedPaymentReminderParams` interface + `sendBrandedPaymentReminder`

---

### Commit 9 — `refactor: extract profile-reminder.ts from email.ts`

**Create** `src/lib/email/profile-reminder.ts`:

- `SendBrandedProfileReminderParams` interface + `sendBrandedProfileReminder`

---

### Commit 10 — `refactor: extract guide-activation.ts and guide-added.ts from email.ts`

**Create** `src/lib/email/guide-activation.ts`:

- `SendBrandedGuideActivationEmailParams` interface + `sendBrandedGuideActivationEmail`

**Create** `src/lib/email/guide-added.ts`:

- `SendBrandedGuideAddedEmailParams` interface + `sendBrandedGuideAddedEmail`

---

### Commit 11 — `refactor: add email/index.ts and delete email.ts god file`

**Create** `src/lib/email/index.ts`:

- Re-exports all public functions from each module

**Delete** `lib/email.ts` (the original 1017-line god file)

---

## Files Summary

| Action | File                                    |
| ------ | --------------------------------------- |
| Create | `src/lib/email/client.ts`               |
| Create | `src/lib/email/booking-confirmation.ts` |
| Create | `src/lib/email/booking-cancellation.ts` |
| Create | `src/lib/email/account-activation.ts`   |
| Create | `src/lib/email/password-reset.ts`       |
| Create | `src/lib/email/invoice.ts`              |
| Create | `src/lib/email/payment-receipt.ts`      |
| Create | `src/lib/email/payment-reminder.ts`     |
| Create | `src/lib/email/profile-reminder.ts`     |
| Create | `src/lib/email/guide-activation.ts`     |
| Create | `src/lib/email/guide-added.ts`          |
| Create | `src/lib/email/index.ts`                |
| Delete | `lib/email.ts`                          |
| Delete | `src/lib/email/.keep`                   |

---

## Final Verification Checklist

Only errors in new/modified code matter. Pre-existing issues in other files can be ignored.

```bash
npx eslint src/lib/email/ --max-warnings 0
pnpm build
pnpm check:folders
pnpm check:structure
```

- [ ] All 12 callers resolve imports via `src/lib/email/index.ts`
- [ ] `grep -rn "from '@/lib/email'" . --include="*.ts" --include="*.tsx"` — all resolve correctly
- [ ] No remaining references to the deleted `lib/email.ts`
- [ ] No lint errors/warnings in `src/lib/email/` files
- [ ] `pnpm build` — no TypeScript errors in new code
- [ ] `pnpm check:folders` + `pnpm check:structure` — new files pass

---

## Functional Verification

### CLI Smoke Tests (curl)

These tests verify that the email-sending API routes still resolve their imports and execute without crashes. They require a running dev server (`pnpm dev`) and valid `ADMIN_SECRET` / `CRON_SECRET` values.

```bash
# 1. Booking confirmation — POST /api/internal/send-booking-confirmation
curl -s -X POST http://localhost:3000/api/internal/send-booking-confirmation \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: $ADMIN_SECRET" \
  -d '{"bookingId": "<valid-booking-id>"}' | jq .

# 2. Payment receipt — POST /api/internal/send-payment-receipt
curl -s -X POST http://localhost:3000/api/internal/send-payment-receipt \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: $ADMIN_SECRET" \
  -d '{"bookingId": "<valid-booking-id>", "paymentId": "<valid-payment-id>"}' | jq .

# 3. Payment reminder — POST /api/internal/send-payment-reminder
curl -s -X POST http://localhost:3000/api/internal/send-payment-reminder \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: $ADMIN_SECRET" \
  -d '{"bookingId": "<valid-booking-id>"}' | jq .

# 4. Profile reminder — POST /api/internal/send-profile-reminder
curl -s -X POST http://localhost:3000/api/internal/send-profile-reminder \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: $ADMIN_SECRET" \
  -d '{"bookingId": "<valid-booking-id>"}' | jq .

# 5. Password reset — POST /api/auth/forgot-password
curl -s -X POST http://localhost:3000/api/auth/forgot-password \
  -H "Content-Type: application/json" \
  -d '{"email": "test@example.com"}' | jq .

# 6. Organizer activation — POST /api/auth/send-organizer-activation
curl -s -X POST http://localhost:3000/api/auth/send-organizer-activation \
  -H "Content-Type: application/json" \
  -H "x-admin-secret: $ADMIN_SECRET" \
  -d '{"userId": "<valid-user-id>", "organisationId": "<valid-org-id>"}' | jq .
```

**Expected:** Each route should return a JSON response (success or validation error), not a 500 Internal Server Error. A 500 with `"Cannot find module"` or `"is not a function"` indicates a broken import.

### Frontend Smoke Tests (browser)

These test the server actions that use email functions via user interactions:

1. **Booking cancellation** — Log in as organizer → open a booking → cancel it → verify cancellation email is sent (check `mail_logs` table)
2. **Guide management** — Log in as organizer → go to guides → add a new guide → verify guide-added email is sent
3. **Invoice sending** — Log in as organizer → open a booking → generate invoice → verify invoice email is sent
4. **Pilgrim password reset** — Log in as organizer → pilgrims list → reset password for a pilgrim → verify email sent

### Mailbox Verification

After triggering any email via the CLI or frontend tests, verify the actual email was delivered:

1. Check the **recipient's real mailbox** (inbox or spam) — confirm the email arrived with correct subject, branding, and content
2. Check the **organizer's mailbox** for CC'd copies (booking confirmation, cancellation emails include the organizer as CC)
3. Verify the **Resend dashboard** ([resend.com/emails](https://resend.com/emails)) — shows delivery status, bounces, and rendered previews for all sent emails

**What to look for:**

- Correct sender name (organization name, not "Rihlaah")
- Correct subject line (Dutch, matches the email type)
- Organization branding (logo, colors) renders properly
- All dynamic data (booking number, amounts, dates, names) is populated
- Reply-to address points to the organization's email
- Links (portal link, password reset link) work and point to the correct URLs

### Database Verification

After running any of the above tests, verify email logging works:

```sql
-- Check recent email logs
SELECT category, recipient_email, subject, created_at
FROM mail_logs
ORDER BY created_at DESC
LIMIT 10;
```

---

## Follow-up (out of scope for 5D)

1. **Migrate last legacy caller** — `sendInvoiceEmail` in `lib/actions/invoice.ts` → `sendBrandedInvoiceEmail`, then delete all 4 legacy functions
2. ~~**Remove `console.log` success messages**~~ (done in this branch) — only `console.error` in catch per project rules (5E cleanup)
3. **Add `organisationId` to remaining functions** — `sendBrandedPaymentReceipt`, `sendBrandedGuideActivationEmail`, `sendBrandedGuideAddedEmail` for consistent DB logging
