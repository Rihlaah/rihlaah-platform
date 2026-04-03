import { NextRequest, NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getOrganizationBranding } from '@/lib/actions/branding';
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';
import { sendBrandedPaymentReceipt } from '@/lib/email';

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
    const { bookingId, paymentAmount, paymentMethod, organisationId } = body;

    if (!bookingId || !paymentAmount || !paymentMethod || !organisationId) {
      return NextResponse.json(
        {
          error:
            'Missing required fields: bookingId, paymentAmount, paymentMethod, and organisationId are required',
        },
        { status: 400 },
      );
    }

    console.log(
      `[Internal API] Sending payment receipt for booking ${bookingId}, amount: ${paymentAmount}`,
    );

    // Step 1: Fetch booking with trip info
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        total_amount,
        trip:trips!left(
          id,
          reisnaam
        )
      `,
      )
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[Internal API] Error fetching booking:', bookingError);
      return NextResponse.json(
        { error: 'Booking not found', details: bookingError?.message },
        { status: 404 },
      );
    }

    // Cast nested relation (Supabase infers array for joined tables)
    const trip = booking.trip as unknown as { id: string; reisnaam: string } | null;

    // Step 2: Calculate financial status
    // Get all payments for this booking
    const { data: payments, error: paymentsError } = await supabaseAdmin
      .from('booking_payments')
      .select('amount, stripe_status')
      .eq('booking_id', bookingId)
      .in('stripe_status', ['paid', 'succeeded']); // Only count successful payments

    if (paymentsError) {
      console.error('[Internal API] Error fetching payments:', paymentsError);
      // Continue with calculation using booking data
    }

    // Calculate paid amount (sum of all successful payments)
    const paidAmount = (payments || []).reduce((sum, payment) => {
      return sum + (Number(payment.amount) || 0);
    }, 0);

    const totalAmount = Number(booking.total_amount) || 0;
    const outstandingAmount = Math.max(0, totalAmount - paidAmount);

    // Step 3: Get main booker email
    const { data: mainBooker, error: bookerError } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('email, first_name, last_name')
      .eq('booking_id', bookingId)
      .eq('type', 'main')
      .single();

    if (bookerError || !mainBooker || !mainBooker.email) {
      console.error('[Internal API] Error fetching main booker:', bookerError);
      return NextResponse.json(
        { error: 'Main booker not found or has no email', details: bookerError?.message },
        { status: 404 },
      );
    }

    // Step 4: Get organization branding
    const { branding, error: brandingError } = await getOrganizationBranding(organisationId);
    if (brandingError) {
      console.warn(
        `[Internal API] Could not load branding for org ${organisationId}: ${brandingError}`,
      );
      // Continue with default branding
    }

    // Step 5: Format customer name
    const customerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Geachte klant';

    // Step 6: Get payment link if outstanding amount > 0
    let paymentLink: string | undefined;
    if (outstandingAmount > 0) {
      // Get the most recent payment link (if available)
      const { data: latestPayment } = await supabaseAdmin
        .from('booking_payments')
        .select('payment_link')
        .eq('booking_id', bookingId)
        .not('payment_link', 'is', null)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (latestPayment?.payment_link) {
        paymentLink = latestPayment.payment_link;
      } else {
        // Generate a payment link (you might want to create a new payment link here)
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://app.rihlaah.com';
        // For now, we'll use a generic link - you might want to create a payment link via Edge Function
        paymentLink = `${siteUrl}/pay/${bookingId}`;
      }
    }

    // Step 7: Send branded payment receipt email
    const emailResult = await sendBrandedPaymentReceipt({
      to: mainBooker.email,
      customerName,
      bookingNumber: booking.booking_number,
      tripName: trip?.reisnaam || 'Reis',
      paymentAmount: Number(paymentAmount),
      paymentMethod,
      totalAmount,
      paidAmount,
      outstandingAmount,
      paymentLink,
      branding,
    });

    if (!emailResult.success) {
      console.error('[Internal API] Failed to send payment receipt email:', emailResult.error);
      return NextResponse.json(
        { error: 'Failed to send email', details: emailResult.error },
        { status: 500 },
      );
    }

    console.log(`[Internal API] Payment receipt email sent successfully to ${mainBooker.email}`);

    // Log email to database (non-blocking)
    if (emailResult && !emailResult.error) {
      try {
        await supabaseAdmin.from('mail_logs').insert({
          booking_id: bookingId,
          recipient_email: mainBooker.email,
          subject: 'Betaling ontvangen',
          category: 'payment_receipt',
        });
      } catch (logError) {
        console.error('[Internal API] Wel gemaild, niet gelogd:', logError);
        // Geen throw, gewoon doorgaan - de mail is al verstuurd
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Payment receipt email sent successfully',
    });
  } catch (error: any) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'send-payment-receipt');
  }
}
