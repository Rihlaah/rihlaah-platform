// Edge Function: Booking Checkout
// POST /api/booking/[booking_id]/checkout
// Creates Stripe Checkout Session

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { BookingCheckoutInputSchema } from "../_shared/booking/booking.schemas.ts";
import { getBookingById, getOrganisationWithStripe } from "../_shared/db/booking.queries.ts";
import { getOrganizationBookingSettings, getTripBookingSettings } from "../_shared/db/booking.queries.ts";
import { mergeBookingSettings } from "../_shared/booking/config.utils.ts";
import { calculatePrice } from "../_shared/booking/price.utils.ts";
import { getOrganisationApplicationFeePercentage, calculateApplicationFee } from "../_shared/stripe/stripeFees.ts";
import { getStripeClient, createCheckoutSession } from "../_shared/stripe/stripeClient.ts";
// Token generation is now handled by RPC function rpc_generate_booking_completion_token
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

    // Parse and validate input
    const body = await req.json();
    const validated = BookingCheckoutInputSchema.parse(body);

    // Get booking with validation (including version for optimistic locking)
    const booking = await getBookingById(supabase, validated.booking_id);
    
    // Ensure booking has version (for optimistic locking)
    if (!booking.version) {
      // If version doesn't exist yet (old records), set default
      booking.version = 1;
    }

    // Validate booking status
    if (booking.booking_status !== "pending") {
      return new Response(
        JSON.stringify({
          error: { message: `Booking is not in pending status (current: ${booking.booking_status})` },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        },
      );
    }

    if (booking.payment_status !== "unpaid") {
      return new Response(
        JSON.stringify({
          error: { message: `Payment already initiated or completed (current: ${booking.payment_status})` },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        },
      );
    }

    // Get trip and organisation settings
    const tripSettings = await getTripBookingSettings(supabase, booking.trip_id);
    const orgSettings = await getOrganizationBookingSettings(supabase, booking.organisation_id);
    
    if (!orgSettings) {
      return new Response(
        JSON.stringify({ error: { message: "Organization booking settings not found" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // Merge settings
    const mergedSettings = mergeBookingSettings(orgSettings, tripSettings || {});

    // Validate booking flags
    if (!mergedSettings.flags.enableBookingUrl) {
      return new Response(
        JSON.stringify({ error: { message: "Booking URL is not enabled for this trip" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    if (!mergedSettings.flags.tripIsBookable) {
      return new Response(
        JSON.stringify({ error: { message: "Trip is not bookable" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        },
      );
    }

    if (mergedSettings.flags.isSoldOut) {
      return new Response(
        JSON.stringify({ error: { message: "Trip is sold out" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409,
        },
      );
    }

    // Use stored prices from booking as source of truth (snapshot pricing)
    // Recalculate for validation only (sanity check)
    const priceInput = {
      roomSelection: booking.room_selection,
      extrasSelection: booking.extras_selection || [],
      depositEnabled: mergedSettings.depositEnabled,
      depositPercentage: mergedSettings.depositPercentage,
    };

    const recalculatedPrice = calculatePrice(priceInput);

    // Compare stored prices with recalculated prices (sanity check)
    const storedTotalAmount = booking.total_amount;
    const recalculatedTotal = recalculatedPrice.totalAmount;
    const priceDifference = Math.abs(storedTotalAmount - recalculatedTotal);
    const priceDifferencePercent = storedTotalAmount > 0 
      ? (priceDifference / storedTotalAmount) * 100 
      : 0;

    // If price difference > 0.01 EUR (1 cent), log warning
    if (priceDifference > 0.01) {
      console.warn(
        `Price mismatch detected for booking ${booking.id}: ` +
        `stored=${storedTotalAmount}, recalculated=${recalculatedTotal}, ` +
        `diff=${priceDifference.toFixed(2)} EUR (${priceDifferencePercent.toFixed(2)}%)`
      );
    }

    // If price difference > 20%, block checkout (PRICE_MISMATCH)
    if (priceDifferencePercent > 20) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: "PRICE_MISMATCH",
          error: {
            message: "Price has changed significantly since booking creation. Please create a new booking.",
            details: {
              stored_total: storedTotalAmount,
              recalculated_total: recalculatedTotal,
              difference_percent: priceDifferencePercent.toFixed(2),
            },
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 409, // Conflict
        },
      );
    }

    // Use stored prices for payment (snapshot is source of truth)
    const paymentAmount = validated.payment_method === "deposit" && booking.deposit_amount
      ? booking.deposit_amount
      : storedTotalAmount;

    // Validate deposit_amount exists if deposit payment method is selected
    if (validated.payment_method === "deposit" && !booking.deposit_amount) {
      return new Response(
        JSON.stringify({
          ok: false,
          code: "DEPOSIT_NOT_AVAILABLE",
          error: {
            message: "Deposit payment is not available for this booking.",
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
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

    // Calculate application fee
    const applicationFeePercentage = await getOrganisationApplicationFeePercentage(
      supabase,
      booking.organisation_id,
    );

    // Calculate application fee using stored total_amount (not paymentAmount, which might be deposit)
    const applicationFeeAmount = calculateApplicationFee({
      totalAmount: storedTotalAmount, // Use full amount for fee calculation
      applicationFeePercentage,
    });

    // Get main booker email and name
    const { data: mainBooker } = await supabase
      .from("booking_pilgrims")
      .select("email, first_name, last_name")
      .eq("booking_id", booking.id)
      .eq("type", "main")
      .single();

    // Generate completion token atomically via RPC
    const { data: tokenRow, error: tokenError } = await supabase.rpc(
      "rpc_generate_booking_completion_token",
      { p_booking_id: booking.id }
    );

    if (tokenError || !tokenRow || tokenRow.length === 0) {
      console.error("Error generating completion token:", tokenError);
      return new Response(
        JSON.stringify({
          error: {
            message: `Failed to generate completion token: ${tokenError?.message || "Unknown error"}`,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    const completionToken = tokenRow[0].token;

    // ---------------------------------------------------------
    // PAYMENT METHOD MAPPING LOGIC
    // ---------------------------------------------------------
    let stripePaymentMethods: Stripe.Checkout.SessionCreateParams.PaymentMethodType[] = ["card"]; // Default start

    // Normaliseer de waarde uit de database (bijv. "iDEAL " -> "ideal")
    const providerKey = (booking.payment_provider || "").toLowerCase().trim();
    
    console.log(`[Checkout] Processing booking ${booking.id}. Provider from DB: '${booking.payment_provider}', Normalized: '${providerKey}'`);
    
    switch (providerKey) {
      case "ideal":
        // Als de gebruiker iDEAL kiest, dwingen we Stripe om ALLEEN iDEAL te tonen.
        // Hierdoor skipt Stripe het keuzescherm en gaat direct naar bankselectie.
        stripePaymentMethods = ["ideal"];
        break;
        
      case "bancontact":
        stripePaymentMethods = ["bancontact"];
        break;
        
      case "credit_card":
      case "credit_debit":
      case "creditcard": // Frontend gebruikt 'creditcard' (zonder underscore)
      case "card": 
        stripePaymentMethods = ["card"];
        break;
        
      default:
        // Fallback: Als er geen (geldige) provider is gekozen, toon alles.
        console.warn(`[Checkout] Unknown or empty provider '${providerKey}', falling back to all options.`);
        stripePaymentMethods = ["card", "ideal", "bancontact"];
    }
    
    console.log(`[Checkout] Sending payment_method_types to Stripe:`, stripePaymentMethods);

    // Create Stripe Checkout Session (external API call - outside transaction)
    const stripe = getStripeClient();
    
    const baseUrl = Deno.env.get("PUBLIC_BOOKING_BASE_URL") || "https://rihlaah.com";
    const successUrl = `${baseUrl}/booking/success?booking=${booking.id}&token=${completionToken}`;
    const cancelUrl = `${baseUrl}/booking/cancel?booking=${booking.id}`;

    const checkoutSession = await createCheckoutSession(
      stripe,
      organisation.stripe_account_id,
      {
        amount: Math.round(paymentAmount * 100), // Convert to cents
        currency: "eur",
        applicationFeeAmount: applicationFeeAmount,
        successUrl,
        cancelUrl,
        customerEmail: mainBooker?.email,
        metadata: {
          booking_id: booking.id,
          organisation_id: booking.organisation_id,
          user_email: mainBooker?.email || "",
        },
        paymentMethodTypes: stripePaymentMethods,
      },
    );

    // Call RPC function to create payment and update booking status in a single transaction
    // Note: Token is already created above via rpc_generate_booking_completion_token
    const { data: checkoutResult, error: rpcError } = await supabase.rpc(
      "rpc_initiate_booking_checkout",
      {
        p_booking_id: booking.id,
        p_expected_version: booking.version || 1, // Get version from booking (if available)
        p_payment_data: {
          amount: paymentAmount,
          currency: "EUR",
          payment_type: validated.payment_method === "deposit" ? "deposit" : "full",
          stripe_checkout_session_id: checkoutSession.id,
          stripe_status: "initiated",
          application_fee_amount: applicationFeeAmount / 100, // Convert back to EUR
        },
        p_token_data: null, // Token already created via RPC above, no need to pass token_data
      }
    );

    if (rpcError || !checkoutResult || checkoutResult.length === 0) {
      console.error("Error initiating checkout via RPC:", rpcError);
      // Note: Stripe session was already created, but DB transaction failed
      // In production, you might want to cancel the Stripe session here
      return new Response(
        JSON.stringify({
          error: {
            message: `Failed to initiate checkout: ${rpcError?.message || "Unknown error"}`,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    // Send afterfill invite email
    if (mainBooker?.email) {
      const mainBookerName = mainBooker.first_name && mainBooker.last_name
        ? `${mainBooker.first_name} ${mainBooker.last_name}`
        : mainBooker.first_name || "Geachte klant";

      const baseUrl = Deno.env.get("PUBLIC_BOOKING_BASE_URL") || "https://rihlaah.com";
      const completionUrl = `${baseUrl}/complete?token=${completionToken}`;

      try {
        await sendBookingEmail({
          to: mainBooker.email,
          type: "booking_afterfill_invite",
          subject: `Vul je gegevens in voor boeking ${checkoutResult[0].booking_number}`,
          templateVariables: {
            name: mainBookerName,
            bookingNumber: checkoutResult[0].booking_number,
            completionUrl,
          },
        });
      } catch (emailError) {
        console.error("Error sending afterfill invite email:", emailError);
        // Non-critical, continue
      }
    }

    // Return checkout URL
    return new Response(
      JSON.stringify({
        ok: true,
        url: checkoutSession.url,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    console.error("Checkout error:", error);
    return new Response(
      JSON.stringify({ error: { message: error.message } }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      },
    );
  }
});

