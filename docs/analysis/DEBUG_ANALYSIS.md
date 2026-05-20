# Debug Analyse: Stripe Webhook Email Flow

## Overzicht

Deze analyse documenteert de volledige flow van de Stripe webhook naar het versturen van de booking confirmation email, inclusief alle betrokken bestanden en code.

---

## 1. De Aanroeper: Edge Function `webhook-stripe`

### 1.1 Bestandslocatie

**Bestand:** `supabase/functions/webhook-stripe/index.ts`

### 1.2 Import Analyse

- **Regel 13:** `import { sendBookingEmail } from "../_shared/email/emailClient.ts";`
  - **Opmerking:** Deze import wordt **NIET** gebruikt voor booking confirmation emails
  - **Gebruik:** Alleen voor `booking_payment_failed` emails (regel 694-702)
  - **Implementatie:** `_shared/email/emailClient.ts` is een abstracte implementatie die alleen console.log doet

### 1.3 De Echte Aanroep (Booking Confirmation)

**Locatie:** Regel 576-619 in `webhook-stripe/index.ts`

**Code:**

```typescript
// =====================================================
// Initial Booking: Send Booking Confirmation
// =====================================================
console.log(`[Webhook] Sending booking confirmation email for initial booking`);

// Get active completion token
const { data: tokenData, error: tokenError } = await supabase
  .from('booking_completion_tokens')
  .select('token')
  .eq('booking_id', returnedBookingId)
  .is('used_at', null)
  .order('created_at', { ascending: false })
  .limit(1)
  .maybeSingle();

if (tokenError) {
  console.error(`[Webhook] Error fetching completion token:`, tokenError);
  // Don't fail the webhook if token fetch fails
} else if (!tokenData || !tokenData.token) {
  console.warn(`[Webhook] No active completion token found for booking ${returnedBookingId}`);
  // Don't fail the webhook if no token found
} else {
  const apiUrl = `${siteUrl}/api/internal/send-booking-confirmation`;

  // WARNING: If siteUrl contains 'localhost', this will fail in production/edge functions
  // Edge Functions run in a different network context and cannot reach localhost
  // Ensure SITE_URL or NEXT_PUBLIC_SITE_URL is set to the production URL
  if (siteUrl.includes('localhost')) {
    console.warn(
      `[Webhook] WARNING: siteUrl contains 'localhost' (${siteUrl}). This will fail in production Edge Functions.`,
    );
  }

  console.log(`[Webhook] Attempting to fetch email API at: ${apiUrl}`);

  try {
    const emailResponse = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-secret': adminSecret,
      },
      body: JSON.stringify({
        bookingId: returnedBookingId,
        token: tokenData.token,
        organisationId: organisationId,
      }),
    });

    console.log(
      `[Webhook] Email API response status: ${emailResponse.status} ${emailResponse.statusText}`,
    );

    if (!emailResponse.ok) {
      const errorText = await emailResponse.text();
      console.error(
        `[Webhook] Email API returned error status ${emailResponse.status}:`,
        errorText,
      );
      console.error(
        `[Webhook] Response headers:`,
        Object.fromEntries(emailResponse.headers.entries()),
      );

      // CRITICAL: Throw error to fail the webhook so Stripe retries and we can see the error in dashboard
      throw new Error(`Email API returned error ${emailResponse.status}: ${errorText}`);
    } else {
      const emailResult = await emailResponse.json();
      console.log(`[Webhook] Booking confirmation email sent successfully:`, emailResult);
    }
  } catch (emailError: any) {
    console.error(`[Webhook] Fetch failed completely - Error name:`, emailError?.name);
    console.error(`[Webhook] Fetch failed completely - Error message:`, emailError?.message);
    console.error(`[Webhook] Fetch failed completely - Error stack:`, emailError?.stack);
    console.error(`[Webhook] Fetch failed completely - Full error:`, emailError);

    // CRITICAL: Throw error to fail the webhook so Stripe retries and we can see the error in dashboard
    throw new Error(
      `Failed to send booking confirmation email: ${emailError?.message || 'Unknown error'}`,
      { cause: emailError },
    );
  }
}
```

### 1.4 Belangrijke Details

- **API URL:** `${siteUrl}/api/internal/send-booking-confirmation`
- **Method:** `POST`
- **Headers:**
  - `Content-Type: application/json`
  - `x-admin-secret: ${adminSecret}` (uit environment variable)
- **Body:**
  ```json
  {
    "bookingId": "uuid",
    "token": "completion_token",
    "organisationId": "uuid"
  }
  ```
- **Error Handling:** Gooit een error als de API een niet-OK status teruggeeft, zodat Stripe retry doet

---

## 2. De Ontvanger: Next.js API Route

### 2.1 Bestandslocatie

**Bestand:** `app/api/internal/send-booking-confirmation/route.ts`

### 2.2 Volledige Code

```typescript
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendBrandedBookingConfirmation } from '@/lib/email';
import { getOrganizationBranding } from '@/lib/actions/branding';
import type { BookingLine } from '@/emails/BookingConfirmationEmail';

// Initialize Supabase admin client (service role for internal API)
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

/**
 * Generate booking lines from booking_pilgrims (same logic as invoice)
 */
function generateBookingLinesFromPilgrims(
  bookingPilgrims:
    | Array<{ person_type_label: string | null; preferred_roomtype: string | null }>
    | undefined,
  roomSelection: any[] | undefined,
  extrasSelection: any[] | undefined,
): BookingLine[] {
  const bookingLines: BookingLine[] = [];

  if (!bookingPilgrims || bookingPilgrims.length === 0) {
    return bookingLines;
  }

  // Group pilgrims by person_type_label + preferred_roomtype
  const grouped = new Map<string, { count: number; personTypeLabel: string; roomType: string }>();

  // Count babies separately (they have no preferred_roomtype)
  let babyCount = 0;

  bookingPilgrims.forEach((pilgrim) => {
    const personTypeLabel = pilgrim.person_type_label || 'Volwassenen';
    const roomType = pilgrim.preferred_roomtype || '';

    // Check if this is a baby
    const isBaby =
      !roomType &&
      (personTypeLabel.toLowerCase().includes('baby') ||
        personTypeLabel.toLowerCase().includes("baby's"));

    if (isBaby) {
      babyCount++;
      return;
    }

    if (!roomType) return;

    const key = `${personTypeLabel}|${roomType}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.count++;
    } else {
      grouped.set(key, {
        count: 1,
        personTypeLabel,
        roomType,
      });
    }
  });

  // Convert to booking lines
  grouped.forEach((group) => {
    // Find price from room_selection
    const roomSelectionItem = roomSelection?.find(
      (room: any) => room.room_type_label === group.roomType,
    );

    const unitPrice = roomSelectionItem?.unit_price_per_person || 0;

    // Convert plural to singular for display
    let displayPersonType = group.personTypeLabel;
    if (displayPersonType === 'Volwassenen') {
      displayPersonType = 'Volwassene';
    } else if (displayPersonType === 'Kinderen') {
      displayPersonType = 'Kind';
    } else if (displayPersonType.endsWith('en')) {
      displayPersonType = displayPersonType.slice(0, -2);
    }

    const label = `${displayPersonType} - ${group.roomType}`;

    bookingLines.push({
      description: label,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  // Add babies as separate line
  if (babyCount > 0) {
    bookingLines.push({
      description: 'Baby (op kamer bij ouders)',
      quantity: babyCount,
      unitPrice: 0,
      total: 0,
    });
  }

  // Add extras
  if (extrasSelection && Array.isArray(extrasSelection)) {
    for (const extra of extrasSelection) {
      const extraName = extra.name || extra.extra_name || 'Extra';
      const quantity = extra.quantity || 1;
      const unitPrice = extra.unit_price || extra.price_per_person || 0;
      const total = extra.total_price || quantity * unitPrice;

      bookingLines.push({
        description: extraName,
        quantity,
        unitPrice,
        total,
      });
    }
  }

  return bookingLines;
}

export async function POST(request: NextRequest) {
  try {
    // Security check: Verify admin secret
    const adminSecret = request.headers.get('x-admin-secret');
    const expectedSecret = process.env.ADMIN_SECRET || 'internal-secret-key-change-in-production';

    if (!adminSecret || adminSecret !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized: Invalid admin secret' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const { bookingId, token, organisationId } = body;

    if (!bookingId || !token || !organisationId) {
      return NextResponse.json(
        { error: 'Missing required fields: bookingId, token, and organisationId are required' },
        { status: 400 },
      );
    }

    console.log(`[Internal API] Sending booking confirmation for booking ${bookingId}`);

    // Step 1: Fetch booking with ALL related data (including room_selection, extras, payment_method, payment_provider)
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        total_amount,
        deposit_amount,
        payment_status,
        payment_method,
        payment_provider,
        room_selection,
        extras_selection,
        trip:trips!left(
          id,
          reisnaam,
          startdatum,
          einddatum
        )
      `,
      )
      .eq('id', bookingId)
      .eq('organisation_id', organisationId)
      .single();

    if (bookingError || !booking) {
      console.error('[Internal API] Error fetching booking:', bookingError);
      return NextResponse.json(
        { error: `Failed to fetch booking: ${bookingError?.message || 'Booking not found'}` },
        { status: 404 },
      );
    }

    // Step 2: Fetch ALL booking_pilgrims for line generation
    const { data: allPilgrims, error: pilgrimsError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('id, first_name, last_name, email, type, person_type_label, preferred_roomtype')
      .eq('booking_id', bookingId);

    if (pilgrimsError) {
      console.error('[Internal API] Error fetching pilgrims:', pilgrimsError);
    }

    // Step 3: Get main booker email
    const mainBooker = allPilgrims?.find((p: any) => p.type === 'main');
    if (!mainBooker || !mainBooker.email) {
      console.error('[Internal API] Main booker email not found');
      return NextResponse.json({ error: 'Main booker email not found' }, { status: 400 });
    }

    // Step 4: Get organization branding (FIX: Actually call the branding function!)
    const { branding, error: brandingError } = await getOrganizationBranding(organisationId);

    if (brandingError) {
      console.warn(
        `[Internal API] Could not load branding for org ${organisationId}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Step 5: Generate booking lines from pilgrims (same logic as invoice)
    const lines = generateBookingLinesFromPilgrims(
      allPilgrims || [],
      booking.room_selection as any[],
      booking.extras_selection as any[],
    );

    // Fallback if no lines generated
    if (lines.length === 0) {
      lines.push({
        description: `${booking.trip?.reisnaam || 'Reis'} - Reizigers`,
        quantity: allPilgrims?.length || 1,
      });
    }

    // Step 6: Calculate ACTUAL payment status from booking_payments table
    const totalAmount = Number(booking.total_amount) || 0;
    const paymentMethod = booking.payment_method || 'full'; // 'deposit' or 'full'
    const paymentProvider = booking.payment_provider || '';

    // Get all successful payments for this booking
    // Include both Stripe payments (stripe_status = 'paid' or 'succeeded')
    // and cash payments (payment_provider = 'cash' or 'contant', regardless of stripe_status)
    const { data: payments, error: paymentsError } = await supabaseAdmin
      .from('booking_payments')
      .select('amount, stripe_status, payment_provider')
      .eq('booking_id', bookingId)
      .or('stripe_status.in.(paid,succeeded),payment_provider.eq.cash,payment_provider.eq.contant'); // Include successful Stripe payments OR cash payments

    if (paymentsError) {
      console.warn(
        '[Internal API] Error fetching payments, using booking data as fallback:',
        paymentsError,
      );
    }

    // Calculate total paid amount (sum of all successful payments)
    const totalPaid = (payments || []).reduce((sum, payment) => {
      return sum + (Number(payment.amount) || 0);
    }, 0);

    // Calculate outstanding balance
    const outstandingBalance = Math.max(0, totalAmount - totalPaid);

    // Determine if this is a cash payment (based on original payment provider)
    const isCashPayment = paymentProvider === 'cash' || paymentProvider === 'contant';

    // For backwards compatibility, keep depositAmount and outstandingAmount
    // But use actual payment data if available
    let finalDepositAmount: number | undefined;
    let outstandingAmount: number | undefined;

    // If we have actual payment data, use that
    if (payments && payments.length > 0) {
      // Use actual paid amount and outstanding balance
      outstandingAmount = outstandingBalance > 0 ? outstandingBalance : undefined;
      // Don't show depositAmount separately if we're showing totalPaid
      finalDepositAmount = undefined;
    } else {
      // Fallback to booking data if no payments found
      const depositAmount = booking.deposit_amount ? Number(booking.deposit_amount) : undefined;
      if (paymentMethod === 'deposit' && depositAmount && !isCashPayment) {
        finalDepositAmount = depositAmount;
        outstandingAmount = totalAmount - depositAmount;
      }
    }

    // Step 7: Format dates
    const formatDate = (date: string | Date | null | undefined): string => {
      if (!date) return 'Niet opgegeven';
      const d = new Date(date);
      return new Intl.DateTimeFormat('nl-NL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(d);
    };

    // Step 8: Construct portal link
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
    const portalLink = `${siteUrl}/booking/complete-profile?token=${token}`;

    // Step 9: Send branded email (FIX: Use the branded function!)
    const customerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Geachte klant';

    const emailResult = await sendBrandedBookingConfirmation({
      to: mainBooker.email,
      customerName,
      bookingNumber: booking.booking_number,
      tripName: booking.trip?.reisnaam || 'Reis',
      startDate: formatDate(booking.trip?.startdatum),
      endDate: formatDate(booking.trip?.einddatum),
      lines,
      totalAmount,
      totalPaid, // NEW: Actual total paid amount
      outstandingBalance, // NEW: Actual outstanding balance
      depositAmount: finalDepositAmount, // Keep for backwards compatibility
      outstandingAmount, // Keep for backwards compatibility
      isCashPayment,
      portalLink,
      branding,
      ccOrganisation: true,
    });

    if (!emailResult.success) {
      console.error('[Internal API] Failed to send email:', emailResult.error);
      return NextResponse.json(
        { error: 'Failed to send email', details: emailResult.error },
        { status: 500 },
      );
    }

    console.log(`[Internal API] Branded email sent successfully to ${mainBooker.email}`);

    return NextResponse.json(
      {
        success: true,
        message: 'Booking confirmation email sent successfully',
        email: mainBooker.email,
      },
      { status: 200 },
    );
  } catch (error: any) {
    console.error('[Internal API] Unexpected error:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        message: error?.message || 'Unknown error',
      },
      { status: 500 },
    );
  }
}
```

---

## 3. Mogelijke Oorzaken van de 500 Error

### 3.1 Potentiële Problemen

#### A. `getOrganizationBranding` Server Action

**Regel 208:** `const { branding, error: brandingError } = await getOrganizationBranding(organisationId);`

**Probleem:** `getOrganizationBranding` is een Next.js Server Action (`'use server'`). Deze kan mogelijk problemen hebben met:

- RLS policies (hoewel `supabaseAdmin` service role gebruikt)
- Context issues in API routes
- Type imports die niet werken in API routes

**Mogelijke Fix:** Gebruik de lokale `getBrandingWithAdmin` functie uit de Edge Function, of maak een vergelijkbare functie in de API route.

#### B. Database Queries met RLS

**Regel 156-177:** Booking query met `.eq('organisation_id', organisationId)`

**Probleem:** Hoewel `supabaseAdmin` service role gebruikt, kan er een mismatch zijn tussen:

- De `organisation_id` in de booking
- De `organisationId` die wordt meegegeven

**Check:** Verifieer of de `organisationId` uit de Edge Function overeenkomt met `booking.organisation_id`.

#### C. Missing Environment Variables

**Regel 8-10:** `process.env.SUPABASE_SERVICE_ROLE_KEY`

**Probleem:** Als deze environment variable niet is gezet in de Next.js app (niet alleen in Edge Function), zal de query falen.

#### D. Type Import Issues

**Regel 5:** `import type { BookingLine } from '@/emails/BookingConfirmationEmail';`

**Probleem:** Type imports kunnen problemen veroorzaken in API routes, vooral met Turbopack.

### 3.2 Debugging Stappen

1. **Check Server Logs:**
   - Kijk naar de volledige error stack trace in de Next.js server logs
   - Zoek naar specifieke error messages zoals "RLS policy violation" of "Permission denied"

2. **Check Environment Variables:**
   - Verifieer dat `SUPABASE_SERVICE_ROLE_KEY` is gezet in de Next.js app
   - Verifieer dat `ADMIN_SECRET` overeenkomt tussen Edge Function en API route

3. **Test de API Route Direct:**
   - Test de API route direct met een curl command of Postman
   - Gebruik dezelfde headers en body als de Edge Function

4. **Check Database Permissions:**
   - Verifieer dat de service role key toegang heeft tot alle benodigde tabellen
   - Check RLS policies (hoewel service role deze zou moeten omzeilen)

---

## 4. Aanbevolen Fixes

### Fix 1: Vervang `getOrganizationBranding` door lokale functie

In plaats van de Server Action te gebruiken, maak een lokale functie in de API route die direct met `supabaseAdmin` werkt (zoals in de Edge Function).

### Fix 2: Verbeter Error Logging

Voeg meer specifieke error logging toe om te zien waar precies de crash plaatsvindt:

- Log na elke database query
- Log de exacte error message en stack trace
- Log de request body en headers

### Fix 3: Add Try-Catch rond specifieke stappen

Wrap elke stap (branding fetch, booking fetch, email send) in een try-catch om te zien welke stap faalt.

---

## 5. Samenvatting

**Flow:**

1. Stripe webhook → Edge Function `webhook-stripe/index.ts`
2. Edge Function doet `fetch()` naar `/api/internal/send-booking-confirmation`
3. Next.js API route `app/api/internal/send-booking-confirmation/route.ts` verwerkt de request
4. API route crasht met 500 error (waarschijnlijk bij `getOrganizationBranding` of database query)

**Meest Waarschijnlijke Oorzaak:**

- `getOrganizationBranding` Server Action werkt niet goed in API routes
- Of een RLS/permission probleem met database queries

**Aanbevolen Actie:**

- Vervang `getOrganizationBranding` door een lokale functie die direct met `supabaseAdmin` werkt
- Voeg uitgebreide error logging toe om de exacte crash locatie te identificeren
