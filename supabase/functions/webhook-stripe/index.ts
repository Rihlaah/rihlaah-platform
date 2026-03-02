// Edge Function: Stripe Webhook
// POST /api/webhooks/stripe
// Handles Stripe webhook events

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import {
  getBookingById,
  hasStripeEventBeenProcessed,
  markStripeEventAsProcessed,
} from '../_shared/db/booking.queries.ts';
import { sendBookingEmail } from '../_shared/email/emailClient.ts';
import { verifyWebhookSignature } from '../_shared/stripe/stripeClient.ts';

// =====================================================
// Branding Helper Function
// =====================================================
// This function fetches organization branding directly from the database
// using the Supabase admin client, avoiding Next.js Server Actions
// which don't work in Edge Functions.

interface EmailBranding {
  logoUrl: string;
  headerBackgroundColor: string;
  buttonColor: string;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
}

const DEFAULT_BRANDING = {
  logoUrl: '',
  headerBackgroundColor: '#D4A574',
  buttonColor: '#2563EB',
  companyName: 'Rihlaah',
  companyEmail: 'info@rihlaah.com',
  companyPhone: '',
};

/**
 * Converts color values to hex format
 * Handles various color formats and returns fallback if conversion fails
 */
function normalizeColor(color: string | null | undefined, fallback: string): string {
  if (!color || color.trim() === '') {
    return fallback;
  }

  // If already hex, return as-is
  if (color.startsWith('#')) {
    return color;
  }

  // If it's rgb/rgba, convert to hex
  const rgbMatch = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (rgbMatch) {
    const r = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
    const g = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
    const b = parseInt(rgbMatch[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`;
  }

  // For modern color functions (lab, oklab, etc.), return fallback
  if (
    color.includes('(') &&
    (color.startsWith('lab') ||
      color.startsWith('oklab') ||
      color.startsWith('oklch') ||
      color.startsWith('lch') ||
      color.startsWith('color'))
  ) {
    console.warn(`[getBrandingWithAdmin] Modern color format detected, using fallback: ${color}`);
    return fallback;
  }

  // Return as-is for named colors or other formats
  return color;
}

/**
 * Fetches branding data for an organization from the database.
 * Uses Supabase admin client directly (no Next.js Server Actions).
 * Always returns a valid branding object, falling back to Rihlaah defaults on error.
 *
 * @param organisationId - The UUID of the organization
 * @param supabaseAdmin - Supabase admin client (with service role key)
 * @returns EmailBranding object ready to use with email templates
 */
async function getBrandingWithAdmin(
  organisationId: string,
  supabaseAdmin: any,
): Promise<EmailBranding> {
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
    // Use organization data if available, otherwise fall back to DEFAULT_BRANDING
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

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: { message: 'Method not allowed' } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 405,
    });
  }

  try {
    // Initialize Supabase client
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // Get webhook signature from headers
    const signature = req.headers.get('stripe-signature');

    // Get webhook secret from environment
    const webhookSecret = Deno.env.get('STRIPE_WEBHOOK_SECRET');

    if (!signature) {
      console.error('[Webhook] Missing stripe-signature header');
      return new Response(
        JSON.stringify({ error: { message: 'Missing stripe-signature header' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    if (!webhookSecret) {
      console.error('[Webhook] STRIPE_WEBHOOK_SECRET is not set');
      return new Response(JSON.stringify({ error: { message: 'Webhook secret not configured' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      });
    }

    // Read request body as text (required for signature verification)
    const body = await req.text();

    // Verify webhook signature
    let event;
    try {
      console.log(`[Webhook] Verifying webhook signature for event...`);
      event = await verifyWebhookSignature(body, signature, webhookSecret);
      console.log(`[Webhook] Signature verified. Event type: ${event.type}, Event ID: ${event.id}`);
    } catch (error) {
      console.error('[Webhook] Webhook signature verification failed:', error);
      return new Response(JSON.stringify({ error: { message: 'Invalid webhook signature' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    // =====================================================
    // IDEMPOTENCY CHECK - Early return if event already processed
    // =====================================================
    const eventId = event.id;
    const alreadyProcessed = await hasStripeEventBeenProcessed(supabase, eventId);

    if (alreadyProcessed) {
      console.log(
        `[Webhook] Idempotency — event ${eventId} (${event.type}) already processed, skipping`,
      );
      return new Response(JSON.stringify({ ok: true, received: true, idempotent: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      });
    }

    // Handle different event types
    switch (event.type) {
      case 'checkout.session.completed': {
        const bookingId = await handleCheckoutSessionCompleted(
          supabase,
          event.data.object,
          eventId,
        );
        if (!bookingId) {
          // If bookingId is null, there was an error but we don't want to fail the webhook
          // Return 200 to prevent Stripe from retrying
          return new Response(
            JSON.stringify({ ok: true, received: true, error: 'Booking ID not found' }),
            {
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              status: 200,
            },
          );
        }
        break;
      }

      case 'payment_intent.payment_failed': {
        await handlePaymentFailed(supabase, event.data.object, eventId);
        break;
      }

      case 'charge.refunded': {
        // TODO: Implement refund handling
        console.log(
          '[Webhook] Charge refunded event received (not yet implemented)',
          event.data.object.id,
        );
        // Don't mark as processed yet (not implemented)
        break;
      }

      case 'charge.dispute.created': {
        // TODO: Implement dispute handling
        console.log(
          '[Webhook] Charge dispute created event received (not yet implemented)',
          event.data.object.id,
        );
        // Don't mark as processed yet (not implemented)
        break;
      }

      default:
        console.log(`[Webhook] Unhandled event type: ${event.type}`);
      // Don't mark as processed (unhandled events)
    }

    return new Response(JSON.stringify({ ok: true, received: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error: any) {
    console.error('[Webhook] Unexpected webhook error:', error);
    console.error('[Webhook] Error message:', error?.message);
    console.error('[Webhook] Error stack:', error?.stack);

    // Return 500 to Stripe so it knows to retry
    return new Response(
      JSON.stringify({
        error: {
          message: error?.message || 'Internal server error',
          type: error?.name || 'UnknownError',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});

/**
 * Handle checkout.session.completed event
 * Returns booking_id for idempotency logging
 * Marks event as processed after successful handling
 *
 * CRITICAL: Throws errors instead of swallowing them to ensure Stripe retries on failure
 */
async function handleCheckoutSessionCompleted(
  supabase: any,
  session: any,
  eventId: string,
): Promise<string | null> {
  console.log(`[Webhook] Processing checkout.session.completed event`);
  console.log(`[Webhook] Session ID: ${session.id}`);
  console.log(`[Webhook] Session metadata:`, JSON.stringify(session.metadata || {}));

  // =====================================================
  // Step 1: Extract metadata
  // =====================================================
  const bookingId = session.metadata?.booking_id;
  const paymentId = session.metadata?.payment_id;

  if (!bookingId) {
    console.error('[Webhook] Missing booking_id in checkout session metadata');
    throw new Error('Missing booking_id in checkout session metadata');
  }

  console.log(`[Webhook] Booking ID: ${bookingId}`);
  console.log(`[Webhook] Payment ID: ${paymentId || 'N/A'}`);

  // =====================================================
  // Step 2: Get booking (always needed for version check etc)
  // =====================================================
  let booking;
  try {
    booking = await getBookingById(supabase, bookingId);
    if (!booking) {
      throw new Error(`Booking ${bookingId} not found`);
    }
    console.log(
      `[Webhook] Booking found: ${booking.booking_number}, payment_method: ${booking.payment_method}`,
    );
  } catch (error: any) {
    console.error(`[Webhook] Error fetching booking ${bookingId}:`, error);
    throw new Error(`Failed to fetch booking: ${error.message}`);
  }

  // =====================================================
  // Step 3: Determine payment type
  // =====================================================
  let paymentType: string;
  let paymentTypeSource: string;

  if (paymentId) {
    // Scenario A: Specific payment (link) - Get payment_type from booking_payments
    console.log(`[Webhook] Found payment_id in metadata: ${paymentId}`);
    console.log(`[Webhook] Fetching payment record to determine payment_type...`);

    const { data: paymentRecord, error: paymentError } = await supabase
      .from('booking_payments')
      .select('payment_type')
      .eq('id', paymentId)
      .maybeSingle();

    if (paymentError) {
      console.error(`[Webhook] Error fetching payment ${paymentId}:`, paymentError);
      throw new Error(`Failed to fetch payment record: ${paymentError.message}`);
    }

    if (!paymentRecord) {
      console.error(`[Webhook] Payment ${paymentId} not found in database`);
      throw new Error(`Payment record ${paymentId} not found`);
    }

    paymentType = paymentRecord.payment_type;
    paymentTypeSource = 'Payment Record';
    console.log(`[Webhook] Payment type from payment record: ${paymentType}`);
  } else {
    // Scenario B: Initial booking - Use booking.payment_method
    console.log(`[Webhook] No payment_id in metadata, using booking payment_method`);
    paymentType = booking.payment_method === 'deposit' ? 'deposit' : 'full';
    paymentTypeSource = 'Booking Config';
    console.log(`[Webhook] Payment type from booking: ${paymentType}`);
  }

  console.log(`[Webhook] Determined payment type: ${paymentType} (Source: ${paymentTypeSource})`);

  // =====================================================
  // Step 4: Call RPC function to process checkout completion
  // =====================================================
  console.log(`[Webhook] Calling RPC: rpc_process_checkout_session_completed`);
  console.log(
    `[Webhook] RPC params:`,
    JSON.stringify({
      p_stripe_checkout_session_id: session.id,
      p_stripe_payment_intent_id: session.payment_intent,
      p_amount_total_cents: session.amount_total,
      p_currency: session.currency,
      p_payment_type: paymentType,
      p_booking_id: bookingId,
      p_expected_version: booking.version || null,
    }),
  );

  const { data: result, error: rpcError } = await supabase.rpc(
    'rpc_process_checkout_session_completed',
    {
      p_stripe_checkout_session_id: session.id,
      p_stripe_payment_intent_id: session.payment_intent,
      p_amount_total_cents: session.amount_total,
      p_currency: session.currency,
      p_payment_type: paymentType,
      p_booking_id: bookingId,
      p_expected_version: booking.version || null,
    },
  );

  // =====================================================
  // Step 5: Error handling - THROW errors, don't swallow them
  // =====================================================
  if (rpcError) {
    console.error('[Webhook] RPC error:', JSON.stringify(rpcError));
    console.error('[Webhook] RPC error message:', rpcError.message);
    console.error('[Webhook] RPC error code:', rpcError.code);
    console.error('[Webhook] RPC error details:', rpcError.details);
    console.error('[Webhook] RPC error hint:', rpcError.hint);

    // Check if it's an idempotency case (already processed)
    if (
      rpcError.message?.includes('already processed') ||
      rpcError.message?.includes('already paid')
    ) {
      console.log(
        `[Webhook] Booking ${bookingId} already processed (idempotency), returning booking_id`,
      );
      // Return bookingId so event can still be logged (idempotency at RPC level)
      return bookingId;
    }

    // For all other errors, THROW to ensure Stripe retries
    throw new Error(
      `RPC call failed: ${rpcError.message || 'Unknown error'} (Code: ${rpcError.code || 'N/A'})`,
    );
  }

  if (!result || result.length === 0) {
    console.error('[Webhook] RPC returned no result');
    throw new Error('RPC returned no result - payment processing may have failed');
  }

  const processedData = result[0];
  console.log(`[Webhook] RPC result:`, JSON.stringify(processedData));

  // Extract data using new out_* property names
  // Note: bookingId and paymentId are already declared from metadata, so we validate instead
  const returnedBookingId = processedData.out_booking_id;
  const bookingNumber = processedData.out_booking_number;
  const returnedPaymentId = processedData.out_payment_id;
  const paymentStatus = processedData.out_payment_status;
  const bookingStatus = processedData.out_booking_status;
  const version = processedData.out_version;

  // Validate that returned booking ID matches metadata (should always match)
  if (returnedBookingId !== bookingId) {
    console.warn(
      `[Webhook] Returned booking ID (${returnedBookingId}) differs from metadata booking ID (${bookingId})`,
    );
    // Use the returned ID as it's the source of truth from the database
    // But log the discrepancy for debugging
  }

  console.log(
    `[Webhook] Extracted data - Booking: ${returnedBookingId} (${bookingNumber}), Payment: ${returnedPaymentId}, Status: ${paymentStatus}`,
  );
  console.log(
    `[Webhook] Booking ${returnedBookingId} confirmed and payment processed successfully`,
  );

  // =====================================================
  // Step 6: Send email (booking confirmation OR payment receipt)
  // =====================================================
  try {
    // Determine email type: if paymentId exists, it's a balance payment (send receipt)
    // Otherwise, it's an initial booking (send confirmation)
    const isBalancePayment = !!paymentId;

    console.log(
      `[Webhook] Preparing to send ${isBalancePayment ? 'payment receipt' : 'booking confirmation'} email for booking ${returnedBookingId}`,
    );

    // Get organisation_id from booking
    const organisationId = booking.organisation_id;
    if (!organisationId) {
      console.error(`[Webhook] No organisation_id found in booking ${returnedBookingId}`);
      // Don't fail the webhook if email fails, just log it
    } else {
      const siteUrl =
        Deno.env.get('SITE_URL') || Deno.env.get('NEXT_PUBLIC_SITE_URL') || 'http://localhost:3000';
      const adminSecret = Deno.env.get('ADMIN_SECRET');
      if (!adminSecret) {
        console.error('[Webhook] ADMIN_SECRET not configured — skipping email notifications');
      } else if (isBalancePayment) {
        // =====================================================
        // Balance Payment: Send Payment Receipt
        // =====================================================
        console.log(`[Webhook] Sending payment receipt email for balance payment`);

        // Get payment amount from payment record
        const { data: paymentRecord, error: paymentRecordError } = await supabase
          .from('booking_payments')
          .select('amount, payment_provider')
          .eq('id', paymentId)
          .single();

        if (paymentRecordError || !paymentRecord) {
          console.error(`[Webhook] Error fetching payment record for receipt:`, paymentRecordError);
          // Continue without email
        } else {
          const apiUrl = `${siteUrl}/api/internal/send-payment-receipt`;

          try {
            const emailResponse = await fetch(apiUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'x-admin-secret': adminSecret,
              },
              body: JSON.stringify({
                bookingId: returnedBookingId,
                paymentAmount: Number(paymentRecord.amount) || 0,
                paymentMethod: paymentRecord.payment_provider || 'online',
                organisationId: organisationId,
              }),
            });

            console.log(
              `[Webhook] Payment receipt API response status: ${emailResponse.status} ${emailResponse.statusText}`,
            );

            if (!emailResponse.ok) {
              const errorText = await emailResponse.text();
              console.error(
                `[Webhook] Payment receipt API returned error status ${emailResponse.status}:`,
                errorText,
              );
              // CRITICAL: Throw error to fail the webhook so Stripe retries
              throw new Error(
                `Payment receipt API returned error ${emailResponse.status}: ${errorText}`,
              );
            } else {
              const emailResult = await emailResponse.json();
              console.log(`[Webhook] Payment receipt email sent successfully:`, emailResult);
            }
          } catch (emailError: any) {
            console.error(`[Webhook] Fetch failed completely - Error name:`, emailError?.name);
            console.error(
              `[Webhook] Fetch failed completely - Error message:`,
              emailError?.message,
            );
            console.error(`[Webhook] Fetch failed completely - Error stack:`, emailError?.stack);
            // CRITICAL: Throw error to fail the webhook so Stripe retries
            throw new Error(
              `Failed to send payment receipt email: ${emailError?.message || 'Unknown error'}`,
              { cause: emailError },
            );
          }
        }
      } else {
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
          console.warn(
            `[Webhook] No active completion token found for booking ${returnedBookingId}`,
          );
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
            console.error(
              `[Webhook] Fetch failed completely - Error message:`,
              emailError?.message,
            );
            console.error(`[Webhook] Fetch failed completely - Error stack:`, emailError?.stack);
            console.error(`[Webhook] Fetch failed completely - Full error:`, emailError);

            // CRITICAL: Throw error to fail the webhook so Stripe retries and we can see the error in dashboard
            throw new Error(
              `Failed to send booking confirmation email: ${emailError?.message || 'Unknown error'}`,
              { cause: emailError },
            );
          }
        }
      }
    }
  } catch (emailFlowError: any) {
    console.error(`[Webhook] Unexpected error in email flow:`, emailFlowError);
    console.error(`[Webhook] Email flow error name:`, emailFlowError?.name);
    console.error(`[Webhook] Email flow error message:`, emailFlowError?.message);
    console.error(`[Webhook] Email flow error stack:`, emailFlowError?.stack);

    // CRITICAL: Re-throw error to fail the webhook so Stripe retries and we can see the error in dashboard
    // Email sending is critical - if it fails, we want to know about it
    throw emailFlowError;
  }

  // Return booking_id (use returnedBookingId as it's the source of truth from database)
  return returnedBookingId;
}

/**
 * Handle payment_intent.payment_failed event
 * Returns booking_id for idempotency logging
 * Marks event as processed after successful handling
 */
async function handlePaymentFailed(
  supabase: any,
  paymentIntent: any,
  eventId: string,
): Promise<string | null> {
  console.log(`[Webhook] Processing payment_intent.payment_failed event`);
  console.log(`[Webhook] Payment Intent ID: ${paymentIntent.id}`);

  // Call RPC function to process payment failure in a single transaction
  const { data: result, error: rpcError } = await supabase.rpc('rpc_process_payment_failed', {
    p_stripe_payment_intent_id: paymentIntent.id,
    p_expected_version: null, // Optional version check (not available here)
  });

  if (rpcError) {
    console.error('[Webhook] Error processing payment failure via RPC:', rpcError);
    // Don't throw - webhook should still return 200 to Stripe
    // But we can't log the event if we don't have a booking_id
    return null;
  }

  if (!result || result.length === 0) {
    console.error('[Webhook] RPC returned no result for payment failure');
    return null;
  }

  const processedData = result[0];
  const bookingId = processedData.booking_id;

  // Get booking and main booker information for email
  const booking = await getBookingById(supabase, bookingId);
  const { data: mainBooker } = await supabase
    .from('booking_pilgrims')
    .select('email, first_name, last_name')
    .eq('booking_id', bookingId)
    .eq('type', 'main')
    .single();

  // Send payment failed email
  if (mainBooker?.email) {
    const mainBookerName =
      mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || 'Geachte klant';

    try {
      await sendBookingEmail({
        to: mainBooker.email,
        type: 'booking_payment_failed',
        subject: `Betaling mislukt voor boeking ${booking.booking_number}`,
        templateVariables: {
          name: mainBookerName,
          bookingNumber: booking.booking_number,
        },
      });
    } catch (emailError) {
      console.error('[Webhook] Error sending payment failed email:', emailError);
      // Non-critical, continue
    }
  }

  console.log(`[Webhook] Payment failed for booking ${bookingId}`);

  // =====================================================
  // IDEMPOTENCY LOGGING - Mark event as processed
  // =====================================================
  try {
    await markStripeEventAsProcessed(supabase, eventId, bookingId, 'payment_intent.payment_failed');
  } catch (logError) {
    // Logging failure is non-critical, but log it
    console.error('[Webhook] Failed to mark stripe event as processed:', logError);
    // Continue - don't fail the webhook response
  }

  // Return booking_id
  return bookingId;
}
