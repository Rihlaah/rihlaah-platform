# Uitleg: `cron-payment-reminders` functie

## Overzicht

De `cron-payment-reminders` functie is een **Supabase Edge Function** die automatisch betalingsherinneringen verstuurt naar klanten die nog een openstaand saldo hebben voor boekingen waarvan de reis over **14 dagen** start.

## Locatie

- **Edge Function:** `supabase/functions/cron-payment-reminders/index.ts`
- **API Route:** `/functions/v1/cron-payment-reminders`
- **Trigger:** GitHub Actions cronjob (dagelijks om 09:00 UTC)

## Doel

Automatisch betalingsherinneringen versturen voor boekingen die:
- Status `confirmed` hebben
- Nog niet volledig betaald zijn (`payment_status != 'paid'`)
- Een openstaand saldo hebben (`outstandingBalance > 0`)
- Een trip hebben die **precies 14 dagen vanaf nu** start
- Nog geen herinnering hebben ontvangen (`payment_reminder_sent = false`)

## Werkwijze

### Stap 1: Security Check

De functie controleert eerst of de request geautoriseerd is:

```typescript
// Controleert of Authorization header overeenkomt met CRON_SECRET
const authHeader = req.headers.get("Authorization");
const expectedSecret = Deno.env.get("CRON_SECRET");
```

- **Vereist:** `Authorization: Bearer {CRON_SECRET}` header
- **Bij fout:** Retourneert `401 Unauthorized`

### Stap 2: Bepaal Target Date

Berekent de datum 14 dagen vanaf nu:

```typescript
const now = new Date();
const targetDate = new Date(now);
targetDate.setDate(targetDate.getDate() + 14);
targetDate.setHours(0, 0, 0, 0); // Start van de dag
```

- Normaliseert naar **start van de dag** (00:00:00) voor nauwkeurige vergelijking
- Alleen trips die **precies** op deze datum starten worden meegenomen

### Stap 3: Haal Relevante Boekingen Op

Query criteria in Supabase:

```typescript
.from("bookings")
.select(`
  id,
  booking_number,
  total_amount,
  organisation_id,
  trip:trips!inner(id, reisnaam, startdatum),
  booking_pilgrims!inner(id, first_name, last_name, email, type)
`)
.eq("booking_status", "confirmed")
.neq("payment_status", "paid")
.eq("payment_reminder_sent", false)
```

**Filtering:**
- `booking_status = 'confirmed'` - Alleen bevestigde boekingen
- `payment_status != 'paid'` - Nog niet volledig betaald
- `payment_reminder_sent = false` - Nog geen herinnering verstuurd
- `trip.startdatum` = target date (14 dagen vanaf nu) - JavaScript filtering

### Stap 4: Filter en Bereken Openstaand Saldo

Voor elke booking wordt het volgende gedaan:

1. **Vind hoofdboeker:**
   ```typescript
   const mainBooker = booking.booking_pilgrims?.find(
     (p: any) => p.type === "main"
   );
   ```

2. **Controleer email:**
   - Als geen email beschikbaar → skip booking
   - Als geen hoofdboeker → skip booking

3. **Haal betalingen op:**
   ```typescript
   .from("booking_payments")
   .select("amount, stripe_status, payment_provider")
   .eq("booking_id", booking.id)
   .or("stripe_status.in.(paid,succeeded),payment_provider.eq.cash,payment_provider.eq.contant")
   ```
   - Haalt alleen **succesvolle** betalingen op:
     - Stripe: `stripe_status IN ('paid', 'succeeded')`
     - Cash: `payment_provider IN ('cash', 'contant')`

4. **Bereken openstaand saldo:**
   ```typescript
   const totalPaid = payments.reduce((sum, payment) => sum + payment.amount, 0);
   const outstandingBalance = Math.max(0, totalAmount - totalPaid);
   ```

5. **Skip als saldo ≤ 0:**
   - Als `outstandingBalance <= 0` → markeer `payment_reminder_sent = true` en skip
   - Voorkomt onnodige herinneringen voor volledig betaalde boekingen

### Stap 5: Verstuur Herinneringen (Sequentieel)

De functie loopt door alle boekingen met openstaand saldo en verstuurt emails **één voor één**:

```typescript
for (const reminder of remindersToSend) {
  // 1. Roep API aan
  const emailResponse = await fetch(`${siteUrl}/api/internal/send-payment-reminder`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-admin-secret": adminSecret,
    },
    body: JSON.stringify({
      bookingId,
      customerEmail,
      customerName,
      bookingNumber,
      tripName,
      startDate,
      outstandingBalance,
      organisationId,
    }),
  });

  // 2. Update database bij succes
  if (emailResponse.ok) {
    await supabase
      .from("bookings")
      .update({ payment_reminder_sent: true })
      .eq("id", bookingId);
  }

  // 3. Wacht 1 seconde (Resend rate limits)
  await sleep(1000);
}
```

**Belangrijke details:**
- **Sequentieel:** Emails worden één voor één verstuurd (niet parallel)
- **Rate limiting:** 1 seconde delay tussen emails (Resend API limits)
- **Non-blocking:** Als één email faalt, gaat de functie door met de rest
- **Database update:** Bij succesvolle verzending wordt `payment_reminder_sent = true` gezet
- **Error handling:** Fouten worden gelogd maar stoppen het proces niet

### Stap 6: Response

De functie retourneert statistieken:

```json
{
  "success": true,
  "message": "Processed X payment reminders",
  "sent": 5,
  "failed": 1,
  "results": [
    {
      "success": true,
      "bookingNumber": "BK-2024-001",
      "email": "klant@example.com"
    },
    {
      "success": false,
      "bookingNumber": "BK-2024-002",
      "email": "klant2@example.com",
      "error": "Email API returned 500: ..."
    }
  ]
}
```

## Integratie Flow

```
GitHub Actions Cronjob (09:00 UTC dagelijks)
    ↓
Supabase Edge Function: cron-payment-reminders
    ↓
/api/internal/send-payment-reminder (Next.js API route)
    ↓
sendBrandedPaymentReminder() (lib/email.ts)
    ↓
Resend API → Email naar klant
```

## Belangrijke Features

### 1. Timing
- Alleen voor trips die **precies 14 dagen vanaf nu** starten
- Gebruikt start van de dag voor nauwkeurige vergelijking

### 2. Openstaand Saldo Check
- Berekent exacte openstaande bedragen
- Skip boekingen zonder saldo automatisch
- Markeert automatisch als "sent" om dubbele herinneringen te voorkomen

### 3. Sequentieel Verzenden
- Emails worden één voor één verstuurd
- 1 seconde delay tussen emails (Resend rate limits)
- Voorkomt API throttling

### 4. Non-Blocking Error Handling
- Als één email faalt, gaat de functie door met de rest
- Alle fouten worden gelogd en gerapporteerd in de response
- Database updates gebeuren alleen bij succesvolle verzending

### 5. Automatische Cleanup
- Boekingen zonder openstaand saldo worden automatisch gemarkeerd als "sent"
- Voorkomt onnodige herinneringen voor volledig betaalde boekingen

## Security

- **Authorization:** Vereist `CRON_SECRET` in Authorization header
- **Service Role:** Gebruikt Supabase Service Role Key voor database toegang
- **Admin Secret:** Gebruikt `ADMIN_SECRET` voor interne API calls

## Environment Variables

Vereiste environment variables:

- `CRON_SECRET` - Secret voor authenticatie van cron requests
- `SUPABASE_URL` - Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` - Service role key voor database toegang
- `SITE_URL` of `NEXT_PUBLIC_SITE_URL` - Base URL voor API calls
- `ADMIN_SECRET` - Secret voor interne API authenticatie

## Monitoring

De functie logt uitgebreid:

- Aantal gevonden boekingen
- Aantal herinneringen om te versturen
- Succes/failure per email
- Totaal aantal succesvol/gefaald

Logs zijn beschikbaar in Supabase Edge Functions logs.

## Edge Cases

1. **Geen email:** Booking wordt overgeslagen, geen error
2. **Geen hoofdboeker:** Booking wordt overgeslagen, geen error
3. **Payment fetch error:** Gebruikt `total_amount` als openstaand saldo (assumeert geen betalingen)
4. **Email API error:** Logt error, gaat door met volgende booking
5. **Database update error:** Logt error, maar email is al verstuurd

## Gerelateerde Bestanden

- **Edge Function:** `supabase/functions/cron-payment-reminders/index.ts`
- **API Route:** `app/api/internal/send-payment-reminder/route.ts`
- **Email Template:** `lib/email.ts` → `sendBrandedPaymentReminder()`
- **GitHub Actions:** `.github/workflows/trigger-reminders.yml`

