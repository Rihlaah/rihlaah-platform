import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { DEFAULT_BRANDING, normalizeColor } from '@/lib/constants/branding';
import { sendBrandedBookingConfirmation } from '@/lib/email';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';
import type { BookingLine } from '@/emails/BookingConfirmationEmail';
import type { EmailBranding } from '@/emails/EmailLayout';
import type { NextRequest } from 'next/server';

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

// =====================================================
// Branding Helper Functions
// =====================================================

/**
 * Fetches branding data for an organization from the database.
 * Uses Supabase admin client directly (no Next.js Server Actions).
 * Always returns a valid branding object, falling back to Rihlaah defaults on error.
 *
 * @param organisationId - The UUID of the organization
 * @returns EmailBranding object ready to use with email templates
 */
async function getBrandingWithAdmin(organisationId: string): Promise<EmailBranding> {
  try {
    console.log(`[getBrandingWithAdmin] Fetching branding for organization: ${organisationId}`);

    // 1. Fetch organisation data
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('id, bedrijfsnaam, email, telefoon')
      .eq('id', organisationId)
      .single();

    if (orgError || !organisation) {
      console.error('[getBrandingWithAdmin] Error fetching organisation:', orgError);
      console.warn('[getBrandingWithAdmin] Using default Rihlaah branding as fallback');
      return DEFAULT_BRANDING;
    }

    // 2. Fetch branding settings
    const { data: settings, error: settingsError } = await supabaseAdmin
      .from('organization_booking_settings')
      .select(
        `
        branding_logo_url,
        branding_header_background_color,
        branding_button_color
      `,
      )
      .eq('organisatie_id', organisationId)
      .single();

    if (settingsError) {
      // Settings might not exist yet - this is okay, use defaults
      console.warn(
        '[getBrandingWithAdmin] No settings found, using defaults:',
        settingsError.message,
      );
    }

    // 3. Build branding object with fallbacks
    const branding: EmailBranding = {
      logoUrl: settings?.branding_logo_url || DEFAULT_BRANDING.logoUrl,
      headerBackgroundColor: normalizeColor(
        settings?.branding_header_background_color,
        DEFAULT_BRANDING.headerBackgroundColor,
      ),
      buttonColor: normalizeColor(settings?.branding_button_color, DEFAULT_BRANDING.buttonColor),
      companyName: organisation.bedrijfsnaam || DEFAULT_BRANDING.companyName,
      companyEmail: organisation.email || DEFAULT_BRANDING.companyEmail,
      companyPhone: organisation.telefoon || DEFAULT_BRANDING.companyPhone,
    };

    console.log('[getBrandingWithAdmin] Successfully fetched branding:', {
      companyName: branding.companyName,
      hasLogo: !!branding.logoUrl,
      headerColor: branding.headerBackgroundColor,
      buttonColor: branding.buttonColor,
    });

    return branding;
  } catch (error: any) {
    console.error('[getBrandingWithAdmin] Unexpected error:', error);
    console.warn('[getBrandingWithAdmin] Using default Rihlaah branding as fallback due to error');
    // Always return a valid branding object, never crash
    return DEFAULT_BRANDING;
  }
}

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

    if (!roomType) {
      return;
    }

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
    const expectedSecret = process.env.ADMIN_SECRET;
    if (!expectedSecret) {
      console.error('[Internal API] ADMIN_SECRET not configured');
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 });
    }

    if (!adminSecret || adminSecret !== expectedSecret) {
      return NextResponse.json({ error: 'Unauthorized: Invalid admin secret' }, { status: 401 });
    }

    // Parse request body
    const body = await request.json();
    const { bookingId, token, organisationId, branding: providedBranding } = body;

    if (!bookingId || !token || !organisationId) {
      return NextResponse.json(
        { error: 'Missing required fields: bookingId, token, and organisationId are required' },
        { status: 400 },
      );
    }

    console.log(`[Internal API] Sending booking confirmation for booking ${bookingId}`);

    // Step 1: Fetch booking with ALL related data (including room_selection, extras, payment_method, payment_provider, discount fields)
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        total_amount,
        deposit_amount,
        discount_amount,
        discount_code_id,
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
        ),
        discount_code:discount_codes!bookings_discount_code_id_fkey(
          code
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

    // Cast nested relation (Supabase infers array for joined tables)
    const trip = booking.trip as unknown as {
      id: string;
      reisnaam: string;
      startdatum: string;
      einddatum: string;
    } | null;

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

    // Step 4: Get organization branding
    // Priority: Use provided branding from request body, otherwise fetch from database
    let branding: EmailBranding;

    if (providedBranding && typeof providedBranding === 'object') {
      // Use provided branding from webhook/request body
      console.log(`[Internal API] Using provided branding from request body`);
      branding = {
        logoUrl: providedBranding.logoUrl || DEFAULT_BRANDING.logoUrl,
        headerBackgroundColor:
          providedBranding.headerBackgroundColor || DEFAULT_BRANDING.headerBackgroundColor,
        buttonColor: providedBranding.buttonColor || DEFAULT_BRANDING.buttonColor,
        companyName: providedBranding.companyName || DEFAULT_BRANDING.companyName,
        companyEmail: providedBranding.companyEmail || DEFAULT_BRANDING.companyEmail,
        companyPhone: providedBranding.companyPhone || DEFAULT_BRANDING.companyPhone,
      };
    } else {
      // Fallback: Fetch branding from database using admin client
      console.log(`[Internal API] No branding provided, fetching from database`);
      branding = await getBrandingWithAdmin(organisationId);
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
        description: `${trip?.reisnaam || 'Reis'} - Reizigers`,
        quantity: allPilgrims?.length || 1,
      });
    }

    // Step 5.5: Add discount line if discount_amount > 0
    const discountAmount = booking.discount_amount ? Number(booking.discount_amount) : 0;
    if (discountAmount > 0) {
      const discountCodeName = (booking.discount_code as any)?.code || null;
      const discountDescription = discountCodeName ? `Korting: ${discountCodeName}` : 'Korting';

      lines.push({
        description: discountDescription,
        quantity: 1,
        unitPrice: -discountAmount, // Negative to show as discount
        total: -discountAmount, // Negative to show as discount
      });
    }

    // Step 6: Calculate ACTUAL payment status from booking_payments table
    // Note: discountAmount is already calculated in Step 5.5 above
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
      if (!date) {
        return 'Niet opgegeven';
      }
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

    // Step 9: Send branded email (FIX: Wrap in try/catch with detailed error logging)
    const customerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Geachte klant';

    try {
      const emailResult = await sendBrandedBookingConfirmation({
        to: mainBooker.email,
        customerName,
        bookingNumber: booking.booking_number,
        tripName: trip?.reisnaam || 'Reis',
        startDate: formatDate(trip?.startdatum),
        endDate: formatDate(trip?.einddatum),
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
        organisationId: organisationId, // From booking context
      });

      if (!emailResult.success) {
        console.error('[Internal API] Failed to send email:', emailResult.error);
        console.error(
          '[Internal API] Email error details:',
          JSON.stringify(emailResult.error, null, 2),
        );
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
    } catch (emailError: any) {
      // FIX: Detailed error logging for email failures
      console.error('[Internal API] Email sending crashed:', emailError);
      console.error('[Internal API] Email error stack:', emailError?.stack);
      console.error('[Internal API] Email error message:', emailError?.message);
      console.error('[Internal API] Booking data context:', {
        bookingId,
        totalAmount,
        discountAmount,
        totalPaid,
        outstandingBalance,
        linesCount: lines.length,
      });

      return NextResponse.json(
        {
          error: 'Email sending failed',
          message: emailError?.message || 'Unknown email error',
          details: emailError?.stack || 'No stack trace available',
        },
        { status: 500 },
      );
    }
  } catch (error: any) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-booking-confirmation');
  }
}
