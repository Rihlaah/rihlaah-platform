import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';
import Stripe from 'stripe';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { checkoutSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

// Create admin client for database operations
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

// Initialize Stripe client
let stripe: Stripe | null = null;
if (process.env.STRIPE_SECRET_KEY) {
  stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, {
    apiVersion: '2025-11-17.clover',
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string }> },
) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success } = rateLimit(`checkout:${ip}`, 10, 15 * 60 * 1000);
    if (!success) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }
    if (!stripe) {
      return NextResponse.json({ error: 'Stripe is not configured' }, { status: 500 });
    }

    const { bookingId } = await params;
    const body = await req.json();
    const validation = validateBody(checkoutSchema, body);
    if (!validation.success) {
      return validation.response;
    }
    const { payment_method } = validation.data;

    if (!bookingId) {
      return NextResponse.json({ error: 'Booking ID is required' }, { status: 400 });
    }

    // Get booking
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .single();

    if (bookingError || !booking) {
      console.error('[booking/checkout] Booking not found:', bookingError);
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }

    // Validate booking status
    if (booking.booking_status !== 'pending') {
      return NextResponse.json(
        { error: `Booking is not in pending status (current: ${booking.booking_status})` },
        { status: 409 },
      );
    }

    if (booking.payment_status !== 'unpaid') {
      return NextResponse.json(
        { error: `Payment already initiated or completed (current: ${booking.payment_status})` },
        { status: 409 },
      );
    }

    // Get organisation with Stripe account
    const { data: organisation, error: orgError } = await supabaseAdmin
      .from('organisaties')
      .select('stripe_account_id, bedrijfsnaam')
      .eq('id', booking.organisation_id)
      .single();

    if (orgError || !organisation) {
      console.error('[booking/checkout] Organisation not found:', orgError);
      return NextResponse.json({ error: 'Organisation not found' }, { status: 404 });
    }

    if (!organisation.stripe_account_id) {
      return NextResponse.json(
        { error: 'Organisation does not have a Stripe account configured' },
        { status: 400 },
      );
    }

    // Determine payment amount
    const paymentAmount =
      payment_method === 'deposit' && booking.deposit_amount
        ? booking.deposit_amount
        : booking.total_amount;

    if (payment_method === 'deposit' && !booking.deposit_amount) {
      return NextResponse.json(
        { error: 'Deposit payment is not available for this booking' },
        { status: 400 },
      );
    }

    // Get main booker email
    const { data: mainBooker } = await supabaseAdmin
      .from('booking_pilgrims')
      .select('email')
      .eq('booking_id', bookingId)
      .eq('is_main_booker', true)
      .single();

    const customerEmail = mainBooker?.email || null;

    // Get base URL for success/cancel URLs
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin;

    // ---------------------------------------------------------
    // GENERATE COMPLETION TOKEN (for after-booking email)
    // ---------------------------------------------------------
    console.log(`[booking/checkout] Generating completion token for booking ${bookingId}`);

    const { data: tokenRow, error: tokenError } = await supabaseAdmin.rpc(
      'rpc_generate_booking_completion_token',
      { p_booking_id: bookingId },
    );

    if (tokenError) {
      console.error('[booking/checkout] Error generating completion token:', tokenError);
      // Non-critical: continue with checkout even if token generation fails
      // The organizer can resend the email later
    } else if (tokenRow && tokenRow.length > 0) {
      console.log(
        `[booking/checkout] Completion token generated successfully: ${tokenRow[0].token.substring(0, 8)}...`,
      );
    } else {
      console.warn('[booking/checkout] Token generation returned empty result');
    }

    // ---------------------------------------------------------
    // PAYMENT METHOD MAPPING LOGIC
    // ---------------------------------------------------------
    let paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] = ['card']; // Default start

    // Normaliseer de waarde uit de database (bijv. "iDEAL " -> "ideal")
    const providerKey = (booking.payment_provider || '').toLowerCase().trim();

    console.log(
      `[booking/checkout] Processing booking ${booking.id}. Provider from DB: '${booking.payment_provider}', Normalized: '${providerKey}'`,
    );

    switch (providerKey) {
      case 'ideal':
        // Als de gebruiker iDEAL kiest, dwingen we Stripe om ALLEEN iDEAL te tonen.
        // Hierdoor skipt Stripe het keuzescherm en gaat direct naar bankselectie.
        paymentMethodTypes = ['ideal'];
        break;

      case 'bancontact':
        paymentMethodTypes = ['bancontact'];
        break;

      case 'credit_card':
      case 'credit_debit':
      case 'creditcard': // Frontend gebruikt 'creditcard' (zonder underscore)
      case 'card':
        paymentMethodTypes = ['card'];
        break;

      default:
        // Fallback: Als er geen (geldige) provider is gekozen, toon alles.
        console.warn(
          `[booking/checkout] Unknown or empty provider '${providerKey}', falling back to all options.`,
        );
        paymentMethodTypes = ['card', 'ideal', 'bancontact'];
    }

    console.log(`[booking/checkout] Sending payment_method_types to Stripe:`, paymentMethodTypes);

    // Create Stripe Checkout Session
    const session = await stripe.checkout.sessions.create(
      {
        payment_method_types: paymentMethodTypes,
        payment_intent_data: {
          application_fee_amount: Math.round(paymentAmount * 0.03), // 3% application fee (adjust as needed)
        },
        line_items: [
          {
            price_data: {
              currency: 'eur',
              product_data: {
                name: `Boeking ${booking.booking_number}`,
                description: `Boeking voor ${organisation.bedrijfsnaam || 'organisatie'}`,
              },
              unit_amount: Math.round(paymentAmount * 100), // Convert to cents
            },
            quantity: 1,
          },
        ],
        mode: 'payment',
        success_url: `${baseUrl}/booking/success?booking_id=${bookingId}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/booking/cancel?booking_id=${bookingId}`,
        customer_email: customerEmail || undefined,
        metadata: {
          booking_id: bookingId,
          booking_number: booking.booking_number,
          organisation_id: booking.organisation_id,
          payment_method: payment_method || 'full',
        },
      },
      {
        stripeAccount: organisation.stripe_account_id,
      },
    );

    return NextResponse.json({
      url: session.url,
      session_id: session.id,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'booking/checkout');
  }
}
