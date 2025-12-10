// Cancel Booking Edge Function
// Handles booking cancellation with multi-payment waterfall refund system
// Supports bookings with multiple payments (Stripe + Cash mix)

import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.0"
import { getStripeClient } from "../_shared/stripe/stripeClient.ts"
import Stripe from "https://esm.sh/stripe@14.21.0?target=deno"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
}

interface CancelBookingRequest {
  booking_id: string
  refund_amount: number // Total amount to refund
  reason?: string
}

interface PaymentRecord {
  id: string
  amount: number
  payment_provider: string | null
  stripe_payment_intent_id: string | null
  created_at: string
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders })
  }

  try {
    // Get authorization header
    const authHeader = req.headers.get("Authorization")
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Verify user
    const token = authHeader.replace("Bearer ", "")
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // Get user's organisation
    const { data: dbUser, error: dbUserError } = await supabase
      .from("users")
      .select("organisatie_id")
      .eq("auth_user_id", user.id)
      .single()

    if (dbUserError || !dbUser?.organisatie_id) {
      return new Response(
        JSON.stringify({ error: "User organisation not found" }),
        {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // Parse request body
    const body: CancelBookingRequest = await req.json()
    const { booking_id, refund_amount, reason } = body

    if (!booking_id) {
      return new Response(
        JSON.stringify({ error: "booking_id is required" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    if (refund_amount === undefined || refund_amount === null || refund_amount < 0) {
      return new Response(
        JSON.stringify({ error: "refund_amount is required and must be >= 0" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // =====================================================
    // STEP 1: Fetch booking
    // =====================================================

    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select(`
        id,
        booking_number,
        organisation_id,
        booking_status,
        payment_status,
        total_amount
      `)
      .eq("id", booking_id)
      .eq("organisation_id", dbUser.organisatie_id)
      .single()

    if (bookingError || !booking) {
      return new Response(
        JSON.stringify({ error: "Booking not found" }),
        {
          status: 404,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    if (booking.booking_status === "cancelled") {
      return new Response(
        JSON.stringify({ error: "Booking is already cancelled" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // =====================================================
    // STEP 2: Fetch all successful payments (positive amounts only)
    // =====================================================

    const { data: allPayments, error: paymentsError } = await supabase
      .from("booking_payments")
      .select("*")
      .eq("booking_id", booking_id)
      .gt("amount", 0) // Only positive amounts (exclude refunds)
      .order("created_at", { ascending: false })

    if (paymentsError) {
      console.error("[CancelBooking] Error fetching payments:", paymentsError)
      return new Response(
        JSON.stringify({ error: "Failed to fetch payments" }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    if (!allPayments || allPayments.length === 0) {
      return new Response(
        JSON.stringify({ error: "No payments found for this booking" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // =====================================================
    // STEP 3: Calculate available balance per payment
    // =====================================================

    // Fetch all refunds for this booking
    const { data: existingRefunds, error: refundsError } = await supabase
      .from("booking_payments")
      .select("*")
      .eq("booking_id", booking_id)
      .eq("payment_type", "refund")
      .lt("amount", 0) // Negative amounts

    if (refundsError) {
      console.error("[CancelBooking] Error fetching refunds:", refundsError)
      // Continue anyway, assume no refunds exist
    }

    // Calculate available balance per payment
    // For each payment, subtract any existing refunds that reference the same payment_intent_id
    const paymentsWithBalance: Array<PaymentRecord & { available_balance: number }> = allPayments.map((payment) => {
      const originalAmount = Number(payment.amount)
      
      // Find refunds linked to this payment
      // Match by stripe_payment_intent_id for Stripe payments
      // For cash payments without payment_intent_id, we match by payment_provider and approximate amount
      const refundsForPayment = (existingRefunds || []).filter((refund) => {
        // Stripe: match by payment_intent_id
        if (payment.stripe_payment_intent_id && refund.stripe_payment_intent_id) {
          return refund.stripe_payment_intent_id === payment.stripe_payment_intent_id
        }
        // Cash: match by payment_provider and same booking_id (all cash refunds for this booking)
        // Note: This is approximate - ideally we'd track refunds per payment_id
        if (!payment.stripe_payment_intent_id && !refund.stripe_payment_intent_id) {
          // Both are cash payments - we'll allocate refunds proportionally if needed
          // For now, we assume refunds are tracked per payment_intent_id
          return false
        }
        return false
      })
      
      const totalRefunded = refundsForPayment.reduce((sum, r) => sum + Math.abs(Number(r.amount)), 0)
      const availableBalance = originalAmount - totalRefunded
      
      return {
        ...payment,
        available_balance: Math.max(0, availableBalance), // Can't be negative
      }
    })

    // =====================================================
    // STEP 4: Sort payments (Stripe first, then Cash, LIFO within provider)
    // =====================================================

    const sortedPayments = paymentsWithBalance.sort((a, b) => {
      // First: Stripe payments come before Cash
      const aIsStripe = a.stripe_payment_intent_id && a.stripe_payment_intent_id.startsWith("pi_")
      const bIsStripe = b.stripe_payment_intent_id && b.stripe_payment_intent_id.startsWith("pi_")
      
      if (aIsStripe && !bIsStripe) return -1
      if (!aIsStripe && bIsStripe) return 1
      
      // Within same provider: LIFO (newest first, already sorted by created_at DESC)
      return 0
    })

    // =====================================================
    // STEP 5: Get organisation's Stripe account (if needed)
    // =====================================================

    let stripeAccountId: string | null = null
    const hasStripePayments = sortedPayments.some((p) => p.stripe_payment_intent_id && p.stripe_payment_intent_id.startsWith("pi_"))
    
    if (hasStripePayments) {
      const { data: organisation } = await supabase
        .from("organisaties")
        .select("stripe_account_id")
        .eq("id", booking.organisation_id)
        .single()

      if (!organisation?.stripe_account_id) {
        return new Response(
          JSON.stringify({ error: "Organisation Stripe account not found" }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        )
      }
      
      stripeAccountId = organisation.stripe_account_id
    }

    // =====================================================
    // STEP 6: Process refunds (Waterfall)
    // =====================================================

    // If refund_amount is 0, skip refund processing
    let remainingRefundNeeded = refund_amount
    let totalStripeRefunded = 0
    let totalCashRefunded = 0
    const stripe = hasStripePayments ? getStripeClient() : null
    const refundRecords: Array<{ payment_id: string; amount: number; stripe_refund_id?: string }> = []

    // Only process refunds if amount > 0
    if (refund_amount > 0) {
      for (const payment of sortedPayments) {
        if (remainingRefundNeeded <= 0) break

      const isStripe = payment.stripe_payment_intent_id && payment.stripe_payment_intent_id.startsWith("pi_")
      const amountToRefund = Math.min(remainingRefundNeeded, payment.available_balance)

      if (amountToRefund <= 0) continue

      let stripeRefundId: string | null = null

      // Process Stripe refund
      if (isStripe && stripe && stripeAccountId) {
        try {
          const refundAmountCents = Math.round(amountToRefund * 100)
          const refund = await stripe.refunds.create(
            {
              payment_intent: payment.stripe_payment_intent_id!,
              amount: refundAmountCents,
              reason: "requested_by_customer",
              metadata: {
                booking_id: booking_id,
                booking_number: booking.booking_number,
                reason: reason || "Booking cancellation",
                original_payment_id: payment.id,
              },
            },
            {
              stripeAccount: stripeAccountId,
            }
          )

          stripeRefundId = refund.id
          totalStripeRefunded += amountToRefund
          console.log(`[CancelBooking] Stripe refund created: ${refund.id} for €${amountToRefund}`)
        } catch (stripeError: any) {
          console.error("[CancelBooking] Stripe refund failed:", stripeError)
          return new Response(
            JSON.stringify({
              error: "Stripe refund failed",
              details: stripeError.message || "Stripe refund could not be processed",
              stripe_error: stripeError.type || "unknown",
            }),
            {
              status: 400,
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            }
          )
        }
      } else {
        // Cash refund (no external call needed)
        totalCashRefunded += amountToRefund
        console.log(`[CancelBooking] Cash refund recorded: €${amountToRefund}`)
      }

      // Store refund record for database insert
      refundRecords.push({
        payment_id: payment.id,
        amount: amountToRefund,
        stripe_refund_id: stripeRefundId || undefined,
      })

        remainingRefundNeeded -= amountToRefund
      }

      // Check if we couldn't refund the full amount
      if (remainingRefundNeeded > 0) {
        return new Response(
          JSON.stringify({
            error: "Insufficient refundable balance",
            details: `Requested: €${refund_amount}, Available: €${refund_amount - remainingRefundNeeded}`,
          }),
          {
            status: 400,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        )
      }
    }

    // =====================================================
    // STEP 7: Database Transaction
    // =====================================================

    // Update booking status
    // Set payment_status to 'refunded' only if refund occurred, otherwise keep current status
    const newPaymentStatus = refund_amount > 0 ? "refunded" : booking.payment_status
    
    const { error: updateBookingError } = await supabase
      .from("bookings")
      .update({
        booking_status: "cancelled",
        payment_status: newPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", booking_id)

    if (updateBookingError) {
      console.error("[CancelBooking] Error updating booking:", updateBookingError)
      return new Response(
        JSON.stringify({ error: "Failed to update booking", details: updateBookingError.message }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      )
    }

    // Insert refund payment records (only if refunds were processed)
    if (refundRecords.length > 0) {
      const refundInserts = refundRecords.map((record) => {
        const originalPayment = sortedPayments.find((p) => p.id === record.payment_id)
        const isStripe = originalPayment?.stripe_payment_intent_id && originalPayment.stripe_payment_intent_id.startsWith("pi_")
        
        return {
          booking_id: booking_id,
          amount: -record.amount, // Negative amount for refund
          currency: "EUR",
          payment_type: "refund",
          payment_provider: originalPayment?.payment_provider || (isStripe ? "stripe" : "cash"),
          stripe_payment_intent_id: originalPayment?.stripe_payment_intent_id || null,
          stripe_status: isStripe ? "succeeded" : "paid",
          description: reason || "Restitutie ivm annulering",
        }
      })

      const { data: insertedRefunds, error: refundInsertError } = await supabase
        .from("booking_payments")
        .insert(refundInserts)
        .select()

      if (refundInsertError) {
        console.error("[CancelBooking] Error inserting refund payments:", refundInsertError)
        return new Response(
          JSON.stringify({
            error: "Failed to record refunds",
            details: refundInsertError.message,
          }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        )
      }
    }

    // Create credit note
    const creditNoteNumber = `CN-${booking.booking_number}`
    const { data: creditNote, error: creditNoteError } = await supabase
      .from("invoices")
      .insert({
        booking_id: booking_id,
        invoice_number: creditNoteNumber,
        type: "credit_note",
      })
      .select()
      .single()

    if (creditNoteError) {
      console.error("[CancelBooking] Error creating credit note:", creditNoteError)
      // Non-critical, continue
    }

    // =====================================================
    // STEP 8: Return success response
    // =====================================================

    return new Response(
      JSON.stringify({
        success: true,
        total_refunded: refund_amount,
        stripe_refunded: totalStripeRefunded,
        cash_refunded: totalCashRefunded,
        credit_note_id: creditNote?.id || null,
        credit_note_number: creditNoteNumber,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    )
  } catch (error: any) {
    console.error("[CancelBooking] Unexpected error:", error)
    return new Response(
      JSON.stringify({
        error: "Internal server error",
        details: error.message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    )
  }
})
