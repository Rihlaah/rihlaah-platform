# 📧 Email Flows Overzicht

## Analyse van alle email templates en hun triggers

| Template Bestand                     | Trigger / Wanneer verstuurd?                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | CC aan Organisatie?                                                                                           |
| :----------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| `BookingConfirmationEmail.tsx`       | **Na succesvolle boeking:**<br/>• **Online betaling:** Stripe webhook `checkout.session.completed` (via `supabase/functions/webhook-stripe/index.ts`) → roept `/api/internal/send-booking-confirmation` aan<br/>• **Cash betaling:** Direct na boeking op `app/(public)/booking/success/page.tsx` → roept `/api/internal/send-booking-confirmation` aan<br/>• **Handmatig opnieuw versturen:** Via dashboard "Stuur boekingsbevestiging opnieuw" (`lib/actions/booking.ts` → `resendBookingCompletionEmail`) | ✅ **Ja** (standaard)<br/>`ccOrganisation: true` → `cc: ccOrganisation ? [branding.companyEmail] : undefined` |
| `AccountActivationEmail.tsx`         | **Wanneer pelgrim status 'actief' wordt:**<br/>• **Cronjob:** Dagelijks via `/api/cron/update-pilgrim-status/route.ts` (checkt trip windows, update status, stuurt email)<br/>• **Na profile completion:** Via `/api/booking/process-completion/route.ts` wanneer gebruiker profiel invult en status wordt 'actief'                                                                                                                                                                                          | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedActivationEmail` (CC verwijderd)                                 |
| `PasswordResetEmail.tsx`             | **Wanneer gebruiker wachtwoord reset aanvraagt:**<br/>• **Publiek:** Via `/api/auth/forgot-password/route.ts` (publieke forgot password pagina)<br/>• **Dashboard:** Via `lib/actions/pilgrims.ts` → `resetPilgrimPassword()` (organisator reset wachtwoord voor pelgrim)                                                                                                                                                                                                                                    | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedPasswordResetEmail`                                              |
| `InvoiceEmail.tsx`                   | **Handmatig door organisator:**<br/>• Via dashboard `/dashboard/organisator/boekingen/[id]/invoice/page.tsx` → klik op "Verstuur factuur" → roept `lib/actions/invoice.ts` → `emailInvoiceToCustomer()` aan                                                                                                                                                                                                                                                                                                  | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedInvoiceEmail`                                                    |
| `BookingCancellationEmail.tsx`       | **Na succesvolle boeking annulering:**<br/>• Via `components/ui/CancelBookingModal.tsx` → na succesvolle annulering via Edge Function `cancel-booking` → roept `lib/actions/booking.ts` → `sendBookingCancellationEmail()` aan                                                                                                                                                                                                                                                                               | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedBookingCancellationEmail`                                        |
| `PaymentReceiptEmail.tsx`            | **Na (deel)betaling op bestaande boeking:**<br/>• **Cash payment:** Via `supabase/functions/organizer-payment-create/index.ts` → na succesvolle cash payment → roept `/api/internal/send-payment-receipt` aan<br/>• **Online balance payment:** Via Stripe webhook `checkout.session.completed` (als `paymentId` bestaat in metadata) → roept `/api/internal/send-payment-receipt` aan                                                                                                                       | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedPaymentReceipt` (CC verwijderd)                                  |
| `ProfileCompletionReminderEmail.tsx` | **Automatische herinnering voor profiel invullen:**<br/>• **Cronjob:** Dagelijks om 09:00 UTC via GitHub Actions → `supabase/functions/cron-reminders/index.ts` → roept `/api/internal/send-profile-reminder` aan<br/>• **Timing:** 7d, 14d, 48u, of 24u voor token expiry (prioriteit: 24h > 48h > 14d > 7d)                                                                                                                                                                                                | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedProfileReminder` (CC verwijderd)                                 |
| `PaymentReminderEmail.tsx`           | **Automatische betalingsherinnering:**<br/>• **Cronjob:** Dagelijks om 09:00 UTC via GitHub Actions → `supabase/functions/cron-payment-reminders/index.ts` → roept `/api/internal/send-payment-reminder` aan<br/>• **Timing:** 14 dagen voor trip startdatum (`trip.startdatum = vandaag + 14 dagen`)<br/>• **Voorwaarde:** `booking_status = 'confirmed'`, `payment_status != 'paid'`, `payment_reminder_sent = false`, en `outstandingBalance > 0`                                                         | ❌ **Nee**<br/>Geen `cc` veld in `sendBrandedPaymentReminder` (CC verwijderd)                                 |

---

## 📋 Details per Email Flow

### 1. BookingConfirmationEmail

**Functie:** `sendBrandedBookingConfirmation()` in `lib/email.ts`  
**CC Logica:** `ccOrganisation = true` (standaard), kan worden overschreven  
**Gebruikte Routes:**

- `/api/internal/send-booking-confirmation` (hoofdroute)
- `app/(public)/booking/success/page.tsx` (cash payments)
- `supabase/functions/webhook-stripe/index.ts` (online payments)
- `lib/actions/booking.ts` → `resendBookingCompletionEmail()` (handmatig opnieuw versturen)

### 2. AccountActivationEmail

**Functie:** `sendBrandedActivationEmail()` in `lib/email.ts`  
**CC Logica:** **Geen CC** (verwijderd - alleen naar klant)  
**Gebruikte Routes:**

- `/api/cron/update-pilgrim-status/route.ts` (dagelijkse cronjob)
- `/api/booking/process-completion/route.ts` (na profile completion)

### 3. PasswordResetEmail

**Functie:** `sendBrandedPasswordResetEmail()` in `lib/email.ts`  
**CC Logica:** **Geen CC** (privacy gevoelig)  
**Gebruikte Routes:**

- `/api/auth/forgot-password/route.ts` (publieke forgot password)
- `lib/actions/pilgrims.ts` → `resetPilgrimPassword()` (dashboard)

### 4. InvoiceEmail

**Functie:** `sendBrandedInvoiceEmail()` in `lib/email.ts`  
**CC Logica:** **Geen CC**  
**Gebruikte Routes:**

- `lib/actions/invoice.ts` → `emailInvoiceToCustomer()` (aanroepen vanuit dashboard)

### 5. BookingCancellationEmail

**Functie:** `sendBrandedBookingCancellationEmail()` in `lib/email.ts`  
**CC Logica:** **Geen CC**  
**Gebruikte Routes:**

- `lib/actions/booking.ts` → `sendBookingCancellationEmail()` (aanroepen vanuit `CancelBookingModal`)

### 6. PaymentReceiptEmail

**Functie:** `sendBrandedPaymentReceipt()` in `lib/email.ts`  
**CC Logica:** **Geen CC** (verwijderd - alleen naar klant)  
**Gebruikte Routes:**

- `/api/internal/send-payment-receipt` (hoofdroute)
- `supabase/functions/organizer-payment-create/index.ts` (cash payments)
- `supabase/functions/webhook-stripe/index.ts` (online balance payments)

### 7. ProfileCompletionReminderEmail

**Functie:** `sendBrandedProfileReminder()` in `lib/email.ts`  
**CC Logica:** **Geen CC** (verwijderd - alleen naar klant)  
**Gebruikte Routes:**

- `/api/internal/send-profile-reminder` (hoofdroute)
- `supabase/functions/cron-reminders/index.ts` (dagelijkse cronjob via GitHub Actions)

### 8. PaymentReminderEmail

**Functie:** `sendBrandedPaymentReminder()` in `lib/email.ts`  
**CC Logica:** **Geen CC** (verwijderd - alleen naar klant)  
**Gebruikte Routes:**

- `/api/internal/send-payment-reminder` (hoofdroute)
- `supabase/functions/cron-payment-reminders/index.ts` (dagelijkse cronjob via GitHub Actions)

---

## 🔍 Opmerkingen

### CC Patterns:

- **Met CC (standaard):** BookingConfirmationEmail (enige email met CC)
- **Zonder CC:** AccountActivationEmail, PaymentReceiptEmail, ProfileCompletionReminderEmail, PaymentReminderEmail, PasswordResetEmail (privacy), InvoiceEmail, BookingCancellationEmail

### Legacy Functions:

- `sendBookingConfirmation()` (legacy) → heeft wel CC: `cc: [organisation.email]`
- `sendActivationEmail()` (legacy) → heeft wel CC: `cc: [organisation.email]`
- `sendPasswordResetEmail()` (legacy) → heeft geen CC
- `sendInvoiceEmail()` (legacy) → heeft geen CC

### Automatische Flows:

- **Cronjobs:** ProfileCompletionReminderEmail, PaymentReminderEmail, AccountActivationEmail (via update-pilgrim-status)
- **Webhooks:** BookingConfirmationEmail, PaymentReceiptEmail (via Stripe webhook)
- **User Actions:** PasswordResetEmail, InvoiceEmail (handmatig)
- **System Events:** BookingCancellationEmail (na annulering), AccountActivationEmail (na profile completion)
