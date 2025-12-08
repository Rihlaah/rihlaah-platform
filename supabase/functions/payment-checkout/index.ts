// Edge Function: Payment Checkout
// POST /api/payment/checkout
// Creates Stripe Checkout Session for an existing booking_payment record

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno";
import { getStripeClient, createCheckoutSession } from "../_shared/stripe/stripeClient.ts";
import { getOrganisationWithStripe } from "../_shared/db/booking.queries.ts";
import { getOrganisationApplicationFeePercentage, calculateApplicationFee } from "../_shared/stripe/stripeFees.ts";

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

    // Parse and validate input
    const body = await req.json();
    const { payment_id } = body;

    if (!payment_id) {
      return new Response(
        JSON.stringify({ error: { message: "Missing required field: payment_id" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 1: Get booking_payment record
    // =====================================================
    const { data: payment, error: paymentError } = await supabase
      .from("booking_payments")
      .select(`
        id,
        booking_id,
        amount,
        currency,
        payment_type,
        stripe_status,
        stripe_checkout_session_id
      `)
      .eq("id", payment_id)
      .single();

    if (paymentError || !payment) {
      return new Response(
        JSON.stringify({ error: { message: "Payment not found" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // Check if payment is already paid
    if (payment.stripe_status === "paid" || payment.stripe_status === "succeeded") {
      return new Response(
        JSON.stringify({ error: { message: "Payment has already been completed" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        },
      );
    }

    // Check if payment already has a checkout session
    if (payment.stripe_checkout_session_id) {
      // Return existing checkout session URL
      const stripe = getStripeClient();
      try {
        const session = await stripe.checkout.sessions.retrieve(payment.stripe_checkout_session_id);
        if (session.url) {
          return new Response(
            JSON.stringify({ url: session.url }),
            {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
              status: 200,
            },
          );
        }
      } catch (error) {
        // Session might be expired, continue to create new one
        console.log("[payment-checkout] Existing session not found or expired, creating new one");
      }
    }

    // =====================================================
    // Step 2: Get booking and organisation
    // =====================================================
    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select("id, organisation_id, total_amount")
      .eq("id", payment.booking_id)
      .single();

    if (bookingError || !booking) {
      return new Response(
        JSON.stringify({ error: { message: "Booking not found" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // Get organisation with Stripe account
    const organisation = await getOrganisationWithStripe(supabase, booking.organisation_id);

    if (!organisation.stripe_account_id) {
      return new Response(
        JSON.stringify({ error: { message: "Organisation does not have a Stripe account configured" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 3: Calculate application fee
    // =====================================================
    const applicationFeePercentage = await getOrganisationApplicationFeePercentage(
      supabase,
      booking.organisation_id,
    );

    // Calculate application fee based on the payment amount (not total booking amount)
    const applicationFeeAmount = calculateApplicationFee({
      totalAmount: parseFloat(payment.amount.toString()),
      applicationFeePercentage,
    });

    // =====================================================
    // Step 4: Get main booker email
    // =====================================================
    const { data: mainBooker } = await supabase
      .from("booking_pilgrims")
      .select("email, first_name, last_name")
      .eq("booking_id", booking.id)
      .eq("type", "main")
      .single();

    // =====================================================
    // Step 5: Create Stripe Checkout Session
    // =====================================================
    const stripe = getStripeClient();
    
    const baseUrl = Deno.env.get("PUBLIC_BOOKING_BASE_URL") || Deno.env.get("NEXT_PUBLIC_APP_URL") || "https://rihlaah.com";
    const successUrl = `${baseUrl}/pay/${payment_id}?status=success`;
    const cancelUrl = `${baseUrl}/pay/${payment_id}?status=cancelled`;

    // Default to all payment methods for organizer-created payments
    const paymentMethodTypes: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] = ["card", "ideal", "bancontact"];

    const checkoutSession = await createCheckoutSession(
      stripe,
      organisation.stripe_account_id,
      {
        amount: Math.round(parseFloat(payment.amount.toString()) * 100), // Convert to cents
        currency: payment.currency.toLowerCase() || "eur",
        applicationFeeAmount: applicationFeeAmount,
        successUrl,
        cancelUrl,
        customerEmail: mainBooker?.email,
        metadata: {
          payment_id: payment.id,
          booking_id: booking.id,
          organisation_id: booking.organisation_id,
          user_email: mainBooker?.email || "",
        },
        paymentMethodTypes,
      },
    );

    // =====================================================
    // Step 6: Update booking_payment with checkout session ID
    // =====================================================
    const { error: updateError } = await supabase
      .from("booking_payments")
      .update({
        stripe_checkout_session_id: checkoutSession.id,
        stripe_status: "initiated",
      })
      .eq("id", payment_id);

    if (updateError) {
      console.error("[payment-checkout] Error updating payment with checkout session ID:", updateError);
      // Note: Stripe session was already created, but DB update failed
      // In production, you might want to cancel the Stripe session here
      return new Response(
        JSON.stringify({
          error: {
            message: "Failed to update payment with checkout session ID",
            details: updateError.message,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    // =====================================================
    // Step 7: Return checkout URL
    // =====================================================
    if (!checkoutSession.url) {
      return new Response(
        JSON.stringify({ error: { message: "Failed to create checkout session - No URL returned" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    return new Response(
      JSON.stringify({ url: checkoutSession.url }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error: any) {
    console.error("[payment-checkout] Unexpected error:", error);
    return new Response(
      JSON.stringify({
        error: {
          message: error.message || "An unexpected error occurred",
        },
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});

