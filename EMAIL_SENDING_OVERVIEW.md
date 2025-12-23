# 📧 Email Sending Overzicht - Complete Codebase Scan

## Overzicht van alle plekken waar e-mails worden verstuurd

| Bestandspad | Type Mail | Trigger | Huidige Implementatie | Direct Resend SDK? |
| :--- | :--- | :--- | :--- | :--- |
| `lib/email.ts` → `sendBookingConfirmation()` | Boekingsbevestiging (Legacy) | Legacy functie, mogelijk nog in gebruik | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `lib/email.ts` → `sendBrandedBookingConfirmation()` | Boekingsbevestiging (Branded) | Wordt aangeroepen via API route | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/internal/send-booking-confirmation/route.ts` | Boekingsbevestiging | **1.** Stripe webhook (`checkout.session.completed`) → `supabase/functions/webhook-stripe/index.ts`<br/>**2.** Cash payment → `app/(public)/booking/success/page.tsx`<br/>**3.** Handmatig opnieuw versturen → `lib/actions/booking.ts` → `resendBookingCompletionEmail()` | ⚠️ Fetch call naar API route → roept `sendBrandedBookingConfirmation()` aan | ❌ Nee (via API route) |
| `supabase/functions/webhook-stripe/index.ts` (regel 576) | Boekingsbevestiging | Stripe webhook `checkout.session.completed` (initial booking) | ⚠️ Fetch call naar `/api/internal/send-booking-confirmation` | ❌ Nee (via API route) |
| `app/(public)/booking/success/page.tsx` (regel 320) | Boekingsbevestiging | Direct na cash payment boeking | ⚠️ Fetch call naar `/api/internal/send-booking-confirmation` | ❌ Nee (via API route) |
| `lib/actions/booking.ts` → `resendBookingCompletionEmail()` | Boekingsbevestiging (Opnieuw versturen) | Handmatig via dashboard "Stuur boekingsbevestiging opnieuw" | ⚠️ Fetch call naar `/api/internal/send-booking-confirmation` | ❌ Nee (via API route) |
| `lib/email.ts` → `sendBrandedActivationEmail()` | Account Activatie (Pelgrim/Organisator) | Wordt aangeroepen via verschillende routes | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/cron/update-pilgrim-status/route.ts` (regel 241) | Account Activatie (Pelgrim) | **1.** Cronjob: Dagelijks checkt trip windows, update status<br/>**2.** Na profile completion → `app/api/booking/process-completion/route.ts` | ✅ Direct call naar `sendBrandedActivationEmail()` | ❌ Nee (via functie) |
| `app/api/booking/process-completion/route.ts` | Account Activatie (Pelgrim) | Wanneer gebruiker profiel invult en status wordt 'actief' | ✅ Direct call naar `sendBrandedActivationEmail()` | ❌ Nee (via functie) |
| `app/api/auth/send-organizer-activation/route.ts` (regel 53) | Account Activatie (Organisator) | Bij aanmaken nieuwe organisator → `app/(dashboard)/admin/organisaties/[id]/page.tsx` of `app/(dashboard)/organisator/mijn-organisatie/page.tsx` | ✅ Direct call naar `sendBrandedActivationEmail()` | ❌ Nee (via functie) |
| `lib/email.ts` → `sendBrandedPasswordResetEmail()` | Wachtwoord Reset | Wordt aangeroepen via verschillende routes | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/auth/forgot-password/route.ts` (regel 138) | Wachtwoord Reset (Publiek) | Publieke forgot password pagina | ✅ Direct call naar `sendBrandedPasswordResetEmail()` | ❌ Nee (via functie) |
| `lib/actions/pilgrims.ts` → `resetPilgrimPassword()` (regel 103) | Wachtwoord Reset (Dashboard) | Organisator reset wachtwoord voor pelgrim | ✅ Direct call naar `sendBrandedPasswordResetEmail()` | ❌ Nee (via functie) |
| `lib/email.ts` → `sendBrandedInvoiceEmail()` | Factuur / Creditnota | Wordt aangeroepen via server action | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `lib/actions/invoice.ts` → `emailInvoiceToCustomer()` | Factuur / Creditnota | Handmatig via dashboard → `/dashboard/organisator/boekingen/[id]/invoice/page.tsx` → klik op "Verstuur factuur" | ✅ Direct call naar `sendBrandedInvoiceEmail()` | ❌ Nee (via functie) |
| `lib/email.ts` → `sendBrandedBookingCancellationEmail()` | Boeking Annulering | Wordt aangeroepen via server action | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `lib/actions/booking.ts` → `sendBookingCancellationEmail()` (regel 226) | Boeking Annulering | Via `components/ui/CancelBookingModal.tsx` → na succesvolle annulering | ✅ Direct call naar `sendBrandedBookingCancellationEmail()` | ❌ Nee (via functie) |
| `lib/email.ts` → `sendBrandedPaymentReceipt()` | Betalingsbewijs | Wordt aangeroepen via API route | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/internal/send-payment-receipt/route.ts` | Betalingsbewijs | **1.** Cash payment → `supabase/functions/organizer-payment-create/index.ts`<br/>**2.** Online balance payment → `supabase/functions/webhook-stripe/index.ts` (regel 517) | ⚠️ Fetch call naar API route → roept `sendBrandedPaymentReceipt()` aan | ❌ Nee (via API route) |
| `supabase/functions/organizer-payment-create/index.ts` (regel 409) | Betalingsbewijs (Cash) | Na succesvolle cash payment | ⚠️ Fetch call naar `/api/internal/send-payment-receipt` | ❌ Nee (via API route) |
| `supabase/functions/webhook-stripe/index.ts` (regel 517) | Betalingsbewijs (Online) | Stripe webhook `checkout.session.completed` (balance payment, als `paymentId` in metadata) | ⚠️ Fetch call naar `/api/internal/send-payment-receipt` | ❌ Nee (via API route) |
| `lib/email.ts` → `sendBrandedProfileReminder()` | Profiel Invullen Herinnering | Wordt aangeroepen via API route | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/internal/send-profile-reminder/route.ts` | Profiel Invullen Herinnering | Cronjob: Dagelijks om 09:00 UTC → `supabase/functions/cron-reminders/index.ts` | ⚠️ Fetch call naar API route → roept `sendBrandedProfileReminder()` aan | ❌ Nee (via API route) |
| `supabase/functions/cron-reminders/index.ts` (regel 267) | Profiel Invullen Herinnering | Cronjob: Dagelijks om 09:00 UTC via GitHub Actions<br/>Timing: 7d, 14d, 48u, of 24u voor token expiry | ⚠️ Fetch call naar `/api/internal/send-profile-reminder` | ❌ Nee (via API route) |
| `lib/email.ts` → `sendBrandedPaymentReminder()` | Betalingsherinnering | Wordt aangeroepen via API route | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `app/api/internal/send-payment-reminder/route.ts` | Betalingsherinnering | Cronjob: Dagelijks om 09:00 UTC → `supabase/functions/cron-payment-reminders/index.ts` | ⚠️ Fetch call naar API route → roept `sendBrandedPaymentReminder()` aan | ❌ Nee (via API route) |
| `supabase/functions/cron-payment-reminders/index.ts` (regel 276) | Betalingsherinnering | Cronjob: Dagelijks om 09:00 UTC via GitHub Actions<br/>14 dagen voor trip startdatum | ⚠️ Fetch call naar `/api/internal/send-payment-reminder` | ❌ Nee (via API route) |
| `lib/email.ts` → `sendBrandedGuideActivationEmail()` | Guide Activatie | Wordt aangeroepen via server action | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `lib/actions/guides.ts` → `createGuide()` (regel 323) | Guide Activatie | Bij aanmaken nieuwe guide (als nieuwe user of nooit ingelogd) | ✅ Direct call naar `sendBrandedGuideActivationEmail()` | ❌ Nee (via functie) |
| `lib/email.ts` → `sendBrandedGuideAddedEmail()` | Guide Toegevoegd | Wordt aangeroepen via server action | ✅ Direct `resend.emails.send()` | ✅ Ja |
| `lib/actions/guides.ts` → `createGuide()` (regel 336) | Guide Toegevoegd | Bij aanmaken guide (als bestaande user die al heeft ingelogd) | ✅ Direct call naar `sendBrandedGuideAddedEmail()` | ❌ Nee (via functie) |
| `supabase/functions/webhook-stripe/index.ts` (regel 697) | Betaling Mislukt | Stripe webhook (mogelijk error handling) | ⚠️ Direct `resend.emails.send()` (via `sendBookingEmail` helper) | ✅ Ja (via helper) |
| `supabase/functions/_shared/email/emailClient.ts` | Helper functie | Wordt gebruikt door `webhook-stripe` | ⚠️ Mogelijk direct Resend of andere implementatie | ❓ Onbekend |
| `app/api/test-email/route.ts` | Test Email | Test route (mogelijk development) | ✅ Direct call naar `sendBookingConfirmation()` | ❌ Nee (via functie) |

## Samenvatting

### Direct Resend SDK Calls (14 functies in `lib/email.ts`):
1. `sendBookingConfirmation()` - Legacy
2. `sendBrandedBookingConfirmation()`
3. `sendBrandedActivationEmail()`
4. `sendActivationEmail()` - Legacy
5. `sendBrandedPasswordResetEmail()`
6. `sendPasswordResetEmail()` - Legacy
7. `sendInvoiceEmail()` - Legacy
8. `sendBrandedInvoiceEmail()`
9. `sendBrandedBookingCancellationEmail()`
10. `sendBrandedPaymentReceipt()`
11. `sendBrandedProfileReminder()`
12. `sendBrandedPaymentReminder()`
13. `sendBrandedGuideActivationEmail()`
14. `sendBrandedGuideAddedEmail()`

### Via API Routes (4 interne routes):
1. `/api/internal/send-booking-confirmation` → roept `sendBrandedBookingConfirmation()` aan
2. `/api/internal/send-payment-receipt` → roept `sendBrandedPaymentReceipt()` aan
3. `/api/internal/send-profile-reminder` → roept `sendBrandedProfileReminder()` aan
4. `/api/internal/send-payment-reminder` → roept `sendBrandedPaymentReminder()` aan

### Via Server Actions:
1. `lib/actions/booking.ts` → `resendBookingCompletionEmail()` → fetch naar API route
2. `lib/actions/booking.ts` → `sendBookingCancellationEmail()` → direct call naar `sendBrandedBookingCancellationEmail()`
3. `lib/actions/invoice.ts` → `emailInvoiceToCustomer()` → direct call naar `sendBrandedInvoiceEmail()`
4. `lib/actions/pilgrims.ts` → `resetPilgrimPassword()` → direct call naar `sendBrandedPasswordResetEmail()`
5. `lib/actions/guides.ts` → `createGuide()` → direct calls naar `sendBrandedGuideActivationEmail()` of `sendBrandedGuideAddedEmail()`

### Via Edge Functions:
1. `supabase/functions/webhook-stripe/index.ts` → fetch naar `/api/internal/send-booking-confirmation` of `/api/internal/send-payment-receipt`
2. `supabase/functions/cron-reminders/index.ts` → fetch naar `/api/internal/send-profile-reminder`
3. `supabase/functions/cron-payment-reminders/index.ts` → fetch naar `/api/internal/send-payment-reminder`
4. `supabase/functions/organizer-payment-create/index.ts` → fetch naar `/api/internal/send-payment-receipt`

### Via API Routes (Publiek):
1. `app/api/auth/forgot-password/route.ts` → direct call naar `sendBrandedPasswordResetEmail()`
2. `app/api/auth/send-organizer-activation/route.ts` → direct call naar `sendBrandedActivationEmail()`
3. `app/api/cron/update-pilgrim-status/route.ts` → direct call naar `sendBrandedActivationEmail()`
4. `app/api/booking/process-completion/route.ts` → direct call naar `sendBrandedActivationEmail()`

### Via Client-Side Pages:
1. `app/(public)/booking/success/page.tsx` → fetch naar `/api/internal/send-booking-confirmation`

## Conclusie

**Alle emails worden uiteindelijk verstuurd via Resend SDK** (`resend.emails.send()`), maar de aanroep gebeurt op verschillende manieren:

1. **Direct**: Via functies in `lib/email.ts` (14 functies)
2. **Via API Routes**: 4 interne routes die de functies aanroepen
3. **Via Server Actions**: Direct calls naar email functies
4. **Via Edge Functions**: Fetch calls naar interne API routes
5. **Via Client-Side**: Fetch calls naar interne API routes

**Voor logging**: We moeten logica toevoegen in `lib/email.ts` bij alle `resend.emails.send()` calls, of in de 4 interne API routes. De meest centrale plek is `lib/email.ts` omdat alle emails daar uiteindelijk doorheen gaan.

