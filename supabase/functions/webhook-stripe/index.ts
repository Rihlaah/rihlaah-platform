// Edge Function: Stripe Webhook
// POST /api/webhooks/stripe
// Handles Stripe webhook events

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { verifyWebhookSignature } from "../_shared/stripe/stripeClient.ts";
import {
  getBookingById,
  hasStripeEventBeenProcessed,
  markStripeEventAsProcessed,
} from "../_shared/db/booking.queries.ts";
import { sendBookingEmail } from "../_shared/email/emailClient.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: { message: "Method not allowed" } }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 405,
      },
    );
  }

  try {
    // Initialize Supabase client
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Get webhook signature from headers
    const signature = req.headers.get("stripe-signature");
    
    // Get webhook secret from environment
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");

    // DEBUGGING START
    console.log(`[DEBUG] Webhook ontvangen. Signature aanwezig: ${!!signature}`);
    console.log(`[DEBUG] Secret geconfigureerd: ${!!webhookSecret}`);
    
    if (webhookSecret) {
        console.log(`[DEBUG] Secret lengte: ${webhookSecret.length}`);
        console.log(`[DEBUG] Secret prefix: ${webhookSecret.substring(0, 8)}...`);
    }
    
    if (signature) {
         console.log(`[DEBUG] Signature header: ${signature.substring(0, 20)}...`);
    }
    // DEBUGGING EIND

    if (!signature) {
      return new Response(
        JSON.stringify({ error: { message: "Missing stripe-signature header" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    if (!webhookSecret) {
      console.error("STRIPE_WEBHOOK_SECRET is not set");
      return new Response(
        JSON.stringify({ error: { message: "Webhook secret not configured" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    // Read request body as text (required for signature verification)
    const body = await req.text();
    
    // DEBUGGING: Body info
    console.log(`[DEBUG] Request body lengte: ${body.length} bytes`);
    console.log(`[DEBUG] Request body preview: ${body.substring(0, 100)}...`);

    // Verify webhook signature
    let event;
    try {
      console.log(`[DEBUG] Start signature verificatie...`);
      event = await verifyWebhookSignature(body, signature, webhookSecret);
      console.log(`[DEBUG] Signature verificatie geslaagd. Event type: ${event.type}, Event ID: ${event.id}`);
    } catch (error) {
      console.error("[DEBUG] Webhook signature verification failed:", error);
      console.error(`[DEBUG] Error message: ${error.message}`);
      console.error(`[DEBUG] Error stack: ${error.stack}`);
      return new Response(
        JSON.stringify({ error: { message: "Invalid webhook signature" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // =====================================================
    // IDEMPOTENCY CHECK - Early return if event already processed
    // =====================================================
    const eventId = event.id;
    const alreadyProcessed = await hasStripeEventBeenProcessed(supabase, eventId);

    if (alreadyProcessed) {
      console.log(`Idempotency — event ${eventId} (${event.type}) already processed, skipping`);
      return new Response(
        JSON.stringify({ ok: true, received: true, idempotent: true }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    // Handle different event types
    switch (event.type) {
      case "checkout.session.completed": {
        await handleCheckoutSessionCompleted(supabase, event.data.object, eventId);
        break;
      }

      case "payment_intent.payment_failed": {
        await handlePaymentFailed(supabase, event.data.object, eventId);
        break;
      }

      case "charge.refunded": {
        // TODO: Implement refund handling
        // - Update booking.payment_status = "refunded"
        // - Update booking.booking_status = "cancelled"
        // - Create booking_payment record with payment_type = "refund"
        console.log("Charge refunded event received (not yet implemented)", event.data.object.id);
        // Don't mark as processed yet (not implemented)
        break;
      }

      case "charge.dispute.created": {
        // TODO: Implement dispute handling
        // - Log dispute
        // - Notify organisation
        // - Update booking status if needed
        console.log("Charge dispute created event received (not yet implemented)", event.data.object.id);
        // Don't mark as processed yet (not implemented)
        break;
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
        // Don't mark as processed (unhandled events)
    }

    return new Response(
      JSON.stringify({ ok: true, received: true }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response(
      JSON.stringify({ error: { message: error.message } }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      },
    );
  }
});

/**
 * Handle checkout.session.completed event
 * Returns booking_id for idempotency logging
 * Marks event as processed after successful handling
 */
async function handleCheckoutSessionCompleted(
  supabase: any,
  session: any,
  eventId: string,
): Promise<string | null> {
  const bookingId = session.metadata?.booking_id;
  if (!bookingId) {
    console.error("Missing booking_id in checkout session metadata");
    return null;
  }

  // Get booking (to determine payment_type and version)
  const booking = await getBookingById(supabase, bookingId);

  // Call RPC function to process checkout completion in a single transaction
  const { data: result, error: rpcError } = await supabase.rpc(
    "rpc_process_checkout_session_completed",
    {
      p_stripe_checkout_session_id: session.id,
      p_stripe_payment_intent_id: session.payment_intent,
      p_amount_total_cents: session.amount_total,
      p_currency: session.currency,
      p_payment_type: booking.payment_method === "deposit" ? "deposit" : "full",
      p_booking_id: bookingId, // Pass booking_id from metadata
      p_expected_version: booking.version || null, // Optional version check
    }
  );

  if (rpcError) {
    // Check if it's an idempotency case (already processed)
    if (rpcError.message?.includes("already processed") || rpcError.message?.includes("already paid")) {
      console.log(`Booking ${bookingId} already processed, skipping`);
      // Return bookingId so event can still be logged (idempotency at RPC level)
      return bookingId;
    }
    console.error("Error processing checkout completion via RPC:", rpcError);
    throw new Error(`Failed to process checkout completion: ${rpcError.message}`);
  }

  if (!result || result.length === 0) {
    console.error("RPC returned no result");
    return bookingId; // Return bookingId even if no result (for logging)
  }

  const processedData = result[0];
  const completionToken = null; // Token is handled in RPC, not needed here for email

  // Get main booker information for email
  const { data: mainBooker } = await supabase
    .from("booking_pilgrims")
    .select("email, first_name, last_name")
    .eq("booking_id", processedData.booking_id)
    .eq("type", "main")
    .single();

  // Send confirmation email
  if (mainBooker?.email) {
    const mainBookerName = mainBooker.first_name && mainBooker.last_name
      ? `${mainBooker.first_name} ${mainBooker.last_name}`
      : mainBooker.first_name || "Geachte klant";

    const paymentStatus = booking.payment_method === "deposit" ? "Aanbetaling betaald" : "Volledig betaald";
    const depositAmount = booking.payment_method === "deposit" ? booking.total_amount : null;

    try {
      await sendBookingEmail({
        to: mainBooker.email,
        type: "booking_confirmation",
        subject: `Bevestiging van je boeking ${processedData.booking_number}`,
        templateVariables: {
          name: mainBookerName,
          bookingNumber: processedData.booking_number,
          amount: booking.total_amount,
          depositAmount,
          paymentStatus,
        },
      });
    } catch (emailError) {
      console.error("Error sending confirmation email:", emailError);
      // Non-critical, continue
    }
  }

  console.log(`Booking ${processedData.booking_id} confirmed and payment processed`);

  // =====================================================
  // IDEMPOTENCY LOGGING - Mark event as processed
  // =====================================================
  try {
    await markStripeEventAsProcessed(
      supabase,
      eventId,
      processedData.booking_id,
      "checkout.session.completed",
    );
  } catch (logError) {
    // Logging failure is non-critical, but log it
    console.error("Failed to mark stripe event as processed:", logError);
    // Continue - don't fail the webhook response
  }

  // Return booking_id
  return processedData.booking_id;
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
  // Call RPC function to process payment failure in a single transaction
  const { data: result, error: rpcError } = await supabase.rpc(
    "rpc_process_payment_failed",
    {
      p_stripe_payment_intent_id: paymentIntent.id,
      p_expected_version: null, // Optional version check (not available here)
    }
  );

  if (rpcError) {
    console.error("Error processing payment failure via RPC:", rpcError);
    // Don't throw - webhook should still return 200 to Stripe
    // But we can't log the event if we don't have a booking_id
    return null;
  }

  if (!result || result.length === 0) {
    console.error("RPC returned no result for payment failure");
    return null;
  }

  const processedData = result[0];
  const bookingId = processedData.booking_id;

  // Get booking and main booker information for email
  const booking = await getBookingById(supabase, bookingId);
  const { data: mainBooker } = await supabase
    .from("booking_pilgrims")
    .select("email, first_name, last_name")
    .eq("booking_id", bookingId)
    .eq("type", "main")
    .single();

  // Send payment failed email
  if (mainBooker?.email) {
    const mainBookerName = mainBooker.first_name && mainBooker.last_name
      ? `${mainBooker.first_name} ${mainBooker.last_name}`
      : mainBooker.first_name || "Geachte klant";

    try {
      await sendBookingEmail({
        to: mainBooker.email,
        type: "booking_payment_failed",
        subject: `Betaling mislukt voor boeking ${booking.booking_number}`,
        templateVariables: {
          name: mainBookerName,
          bookingNumber: booking.booking_number,
        },
      });
    } catch (emailError) {
      console.error("Error sending payment failed email:", emailError);
      // Non-critical, continue
    }
  }

  console.log(`Payment failed for booking ${bookingId}`);

  // =====================================================
  // IDEMPOTENCY LOGGING - Mark event as processed
  // =====================================================
  try {
    await markStripeEventAsProcessed(
      supabase,
      eventId,
      bookingId,
      "payment_intent.payment_failed",
    );
  } catch (logError) {
    // Logging failure is non-critical, but log it
    console.error("Failed to mark stripe event as processed:", logError);
    // Continue - don't fail the webhook response
  }

  // Return booking_id
  return bookingId;
}

