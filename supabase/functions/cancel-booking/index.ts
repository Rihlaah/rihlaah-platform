// Cancel Booking Edge Function
// Handles booking cancellation with multi-payment waterfall refund system
// Supports bookings with multiple payments (Stripe + Cash mix)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.0';
import Stripe from 'https://esm.sh/stripe@14.21.0?target=deno';

import { getStripeClient } from '../_shared/stripe/stripeClient.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface CancelBookingRequest {
  booking_id: string;
  refund_amount: number; // Total amount to refund
  reason?: string;
}

interface PaymentRecord {
  id: string;
  amount: number;
  payment_provider: string | null;
  stripe_payment_intent_id: string | null;
  created_at: string;
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // Get authorization header
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Initialize Supabase client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Verify user
    const token = authHeader.replace('Bearer ', '');
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get user's organisation
    const { data: dbUser, error: dbUserError } = await supabase
      .from('users')
      .select('organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbUserError || !dbUser?.organisatie_id) {
      return new Response(JSON.stringify({ error: 'User organisation not found' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Parse request body
    const body: CancelBookingRequest = await req.json();
    const { booking_id, refund_amount, reason } = body;

    if (!booking_id) {
      return new Response(JSON.stringify({ error: 'booking_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (refund_amount === undefined || refund_amount === null || refund_amount < 0) {
      return new Response(JSON.stringify({ error: 'refund_amount is required and must be >= 0' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // =====================================================
    // STEP 1: Fetch booking
    // =====================================================

    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        organisation_id,
        booking_status,
        payment_status,
        total_amount
      `,
      )
      .eq('id', booking_id)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return new Response(JSON.stringify({ error: 'Booking not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (booking.booking_status === 'cancelled') {
      return new Response(JSON.stringify({ error: 'Booking is already cancelled' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // =====================================================
    // STEP 2: Fetch all successful payments (only if refund is needed)
    // =====================================================

    // Only fetch payments if we need to process refunds
    // If refund_amount === 0 (no_refund), we can skip payment validation
    let allPayments: PaymentRecord[] = [];

    if (refund_amount > 0) {
      const { data: payments, error: paymentsError } = await supabase
        .from('booking_payments')
        .select('*')
        .eq('booking_id', booking_id)
        .gt('amount', 0) // Only positive amounts (exclude refunds)
        .order('created_at', { ascending: false });

      if (paymentsError) {
        console.error('[CancelBooking] Error fetching payments:', paymentsError);
        return new Response(JSON.stringify({ error: 'Failed to fetch payments' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!payments || payments.length === 0) {
        return new Response(JSON.stringify({ error: 'No payments found for this booking' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      allPayments = payments;
    }

    // =====================================================
    // STEP 3: Calculate available balance per payment (only if refund needed)
    // =====================================================

    let paymentsWithBalance: Array<PaymentRecord & { available_balance: number }> = [];
    let sortedPayments: Array<PaymentRecord & { available_balance: number }> = [];
    let stripeAccountId: string | null = null;

    // Only process payment balances if we need to refund
    if (refund_amount > 0 && allPayments.length > 0) {
      // Fetch all refunds for this booking
      const { data: existingRefunds, error: refundsError } = await supabase
        .from('booking_payments')
        .select('*')
        .eq('booking_id', booking_id)
        .eq('payment_type', 'refund')
        .lt('amount', 0); // Negative amounts

      if (refundsError) {
        console.error('[CancelBooking] Error fetching refunds:', refundsError);
        // Continue anyway, assume no refunds exist
      }

      // Calculate available balance per payment
      // For each payment, subtract any existing refunds that reference the same payment_intent_id
      paymentsWithBalance = allPayments.map((payment) => {
        const originalAmount = Number(payment.amount);

        // Find refunds linked to this payment
        // Match by stripe_payment_intent_id for Stripe payments
        // For cash payments without payment_intent_id, we match by payment_provider and approximate amount
        const refundsForPayment = (existingRefunds || []).filter((refund) => {
          // Stripe: match by payment_intent_id
          if (payment.stripe_payment_intent_id && refund.stripe_payment_intent_id) {
            return refund.stripe_payment_intent_id === payment.stripe_payment_intent_id;
          }
          // Cash: match by payment_provider and same booking_id (all cash refunds for this booking)
          // Note: This is approximate - ideally we'd track refunds per payment_id
          if (!payment.stripe_payment_intent_id && !refund.stripe_payment_intent_id) {
            // Both are cash payments - we'll allocate refunds proportionally if needed
            // For now, we assume refunds are tracked per payment_intent_id
            return false;
          }
          return false;
        });

        const totalRefunded = refundsForPayment.reduce(
          (sum, r) => sum + Math.abs(Number(r.amount)),
          0,
        );
        const availableBalance = originalAmount - totalRefunded;

        return {
          ...payment,
          available_balance: Math.max(0, availableBalance), // Can't be negative
        };
      });

      // =====================================================
      // STEP 4: Sort payments (Stripe first, then Cash, LIFO within provider)
      // =====================================================

      sortedPayments = paymentsWithBalance.sort((a, b) => {
        // First: Stripe payments come before Cash
        const aIsStripe =
          a.stripe_payment_intent_id && a.stripe_payment_intent_id.startsWith('pi_');
        const bIsStripe =
          b.stripe_payment_intent_id && b.stripe_payment_intent_id.startsWith('pi_');

        if (aIsStripe && !bIsStripe) {return -1;}
        if (!aIsStripe && bIsStripe) {return 1;}

        // Within same provider: LIFO (newest first, already sorted by created_at DESC)
        return 0;
      });

      // =====================================================
      // STEP 5: Get organisation's Stripe account (if needed)
      // =====================================================

      const hasStripePayments = sortedPayments.some(
        (p) => p.stripe_payment_intent_id && p.stripe_payment_intent_id.startsWith('pi_'),
      );

      if (hasStripePayments) {
        const { data: organisation } = await supabase
          .from('organisaties')
          .select('stripe_account_id')
          .eq('id', booking.organisation_id)
          .single();

        if (!organisation?.stripe_account_id) {
          return new Response(JSON.stringify({ error: 'Organisation Stripe account not found' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        stripeAccountId = organisation.stripe_account_id;
      }
    }

    // =====================================================
    // STEP 6: Process refunds (Waterfall) - Only if refund_amount > 0
    // =====================================================

    let remainingRefundNeeded = refund_amount;
    let totalStripeRefunded = 0;
    let totalCashRefunded = 0;
    const stripe =
      refund_amount > 0 &&
      sortedPayments.length > 0 &&
      sortedPayments.some(
        (p) => p.stripe_payment_intent_id && p.stripe_payment_intent_id.startsWith('pi_'),
      )
        ? getStripeClient()
        : null;
    const refundRecords: Array<{ payment_id: string; amount: number; stripe_refund_id?: string }> =
      [];

    // Only process refunds if amount > 0
    if (refund_amount > 0 && sortedPayments.length > 0) {
      for (const payment of sortedPayments) {
        if (remainingRefundNeeded <= 0) {break;}

        const isStripe =
          payment.stripe_payment_intent_id && payment.stripe_payment_intent_id.startsWith('pi_');
        const amountToRefund = Math.min(remainingRefundNeeded, payment.available_balance);

        if (amountToRefund <= 0) {continue;}

        let stripeRefundId: string | null = null;

        // Process Stripe refund
        if (isStripe && stripe && stripeAccountId) {
          try {
            const refundAmountCents = Math.round(amountToRefund * 100);
            const refund = await stripe.refunds.create(
              {
                payment_intent: payment.stripe_payment_intent_id!,
                amount: refundAmountCents,
                reason: 'requested_by_customer',
                metadata: {
                  booking_id: booking_id,
                  booking_number: booking.booking_number,
                  reason: reason || 'Booking cancellation',
                  original_payment_id: payment.id,
                },
              },
              {
                stripeAccount: stripeAccountId,
              },
            );

            stripeRefundId = refund.id;
            totalStripeRefunded += amountToRefund;
            console.log(
              `[CancelBooking] Stripe refund created: ${refund.id} for €${amountToRefund}`,
            );
          } catch (stripeError: any) {
            console.error('[CancelBooking] Stripe refund failed:', stripeError);
            return new Response(
              JSON.stringify({
                error: 'Stripe refund failed',
                details: stripeError.message || 'Stripe refund could not be processed',
                stripe_error: stripeError.type || 'unknown',
              }),
              {
                status: 400,
                headers: { ...corsHeaders, 'Content-Type': 'application/json' },
              },
            );
          }
        } else {
          // Cash refund (no external call needed)
          totalCashRefunded += amountToRefund;
          console.log(`[CancelBooking] Cash refund recorded: €${amountToRefund}`);
        }

        // Store refund record for database insert
        refundRecords.push({
          payment_id: payment.id,
          amount: amountToRefund,
          stripe_refund_id: stripeRefundId || undefined,
        });

        remainingRefundNeeded -= amountToRefund;
      }

      // Check if we couldn't refund the full amount
      if (remainingRefundNeeded > 0) {
        return new Response(
          JSON.stringify({
            error: 'Insufficient refundable balance',
            details: `Requested: €${refund_amount}, Available: €${refund_amount - remainingRefundNeeded}`,
          }),
          {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
    }

    // =====================================================
    // STEP 7: Database Transaction
    // =====================================================

    // Update booking status
    // Set payment_status to 'refunded' only if refund occurred, otherwise keep current status
    const newPaymentStatus = refund_amount > 0 ? 'refunded' : booking.payment_status;

    const { error: updateBookingError } = await supabase
      .from('bookings')
      .update({
        booking_status: 'cancelled',
        payment_status: newPaymentStatus,
        updated_at: new Date().toISOString(),
      })
      .eq('id', booking_id);

    if (updateBookingError) {
      console.error('[CancelBooking] Error updating booking:', updateBookingError);
      return new Response(
        JSON.stringify({ error: 'Failed to update booking', details: updateBookingError.message }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      );
    }

    // =====================================================
    // STEP 7.5: Expire booking completion tokens
    // =====================================================
    // This prevents reminder emails from being sent for cancelled bookings
    // and blocks access to the complete-profile page
    const { error: tokenExpireError } = await supabase
      .from('booking_completion_tokens')
      .update({ expires_at: new Date().toISOString() })
      .eq('booking_id', booking_id)
      .is('used_at', null); // Only expire unused tokens

    if (tokenExpireError) {
      // Non-critical error - log but continue
      console.warn('[CancelBooking] Error expiring booking tokens:', tokenExpireError);
    } else {
      console.log('[CancelBooking] Expired booking completion tokens for booking:', booking_id);
    }

    // =====================================================
    // STEP 7.6: Remove pilgrims from trip (Operational Cleanup)
    // =====================================================
    // Only deletes active trip participation, keeps history in booking_pilgrims intact.
    // This frees up room spots and removes them from trip participant lists.
    if (booking.booking_number) {
      const { error: tripPilgrimsError, count: deletedCount } = await supabase
        .from('trip_pilgrims')
        .delete({ count: 'exact' })
        .eq('booking_number', booking.booking_number);

      if (tripPilgrimsError) {
        console.warn(
          '[CancelBooking] Error removing trip_pilgrims (non-critical):',
          tripPilgrimsError,
        );
      } else {
        console.log(
          `[CancelBooking] Removed ${deletedCount} pilgrim(s) from trip_pilgrims for booking: ${booking.booking_number}`,
        );
      }
    } else {
      console.warn('[CancelBooking] Could not remove trip_pilgrims: booking_number missing');
    }

    // Insert refund payment records (only if refunds were processed)
    if (refundRecords.length > 0) {
      const refundInserts = refundRecords.map((record) => {
        const originalPayment = sortedPayments.find((p) => p.id === record.payment_id);
        const isStripe =
          originalPayment?.stripe_payment_intent_id &&
          originalPayment.stripe_payment_intent_id.startsWith('pi_');

        return {
          booking_id: booking_id,
          amount: -record.amount, // Negative amount for refund
          currency: 'EUR',
          payment_type: 'refund',
          payment_provider: originalPayment?.payment_provider || (isStripe ? 'stripe' : 'cash'),
          stripe_payment_intent_id: originalPayment?.stripe_payment_intent_id || null,
          stripe_status: isStripe ? 'succeeded' : 'paid',
          description: reason || 'Restitutie ivm annulering',
        };
      });

      const { data: insertedRefunds, error: refundInsertError } = await supabase
        .from('booking_payments')
        .insert(refundInserts)
        .select();

      if (refundInsertError) {
        console.error('[CancelBooking] Error inserting refund payments:', refundInsertError);
        return new Response(
          JSON.stringify({
            error: 'Failed to record refunds',
            details: refundInsertError.message,
          }),
          {
            status: 500,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        );
      }
    }

    // =====================================================
    // STEP 8: Create credit note using rpc_create_invoice
    // =====================================================

    let creditNote: any = null;
    let creditNoteNumber: string | null = null;
    let cancellationFee = 0;

    // Scenario A: Refund needed (refund_amount > 0)
    // Use existing logic with originalTotal and cancellationFee
    if (refund_amount > 0) {
      const originalTotal = Number(booking.total_amount) || 0;

      // FIX: Calculate total actually paid (for partial payments logic)
      const totalPaid = allPayments.reduce((sum, p) => sum + Number(p.amount), 0);

      const refundAmount = refund_amount; // What customer gets back

      // FIX: Fee is retained from what was PAID, not from total booking value
      cancellationFee = totalPaid - refundAmount;
      cancellationFee = Math.max(0, cancellationFee); // Safety check: can't be negative

      // Create credit note via RPC function
      // p_total_amount: negative originalTotal (we credit the full booking)
      // p_correction_amount: positive cancellationFee (the costs/fees)
      const { data: creditNoteResult, error: creditNoteError } = await supabase.rpc(
        'rpc_create_invoice',
        {
          p_booking_id: booking_id,
          p_type: 'credit_note',
          p_total_amount: -originalTotal, // Negative: we credit the full booking
          p_correction_amount: cancellationFee, // Positive: cancellation fees
          p_invoice_date: null, // Use NOW() (current date for credit note)
        },
      );

      if (creditNoteError) {
        console.error('[CancelBooking] Error creating credit note:', creditNoteError);
        // Non-critical, continue
      } else {
        // Extract invoice_number from RPC result
        // RPC returns TABLE, so we get an array
        creditNote =
          Array.isArray(creditNoteResult) && creditNoteResult.length > 0
            ? creditNoteResult[0]
            : null;
        creditNoteNumber = creditNote?.invoice_number || null;
      }
    } else {
      // Scenario B: No refund (refund_amount === 0)
      // Check if an invoice exists for this booking
      const { data: existingInvoice, error: invoiceCheckError } = await supabase
        .from('invoices')
        .select('id, invoice_number')
        .eq('booking_id', booking_id)
        .eq('type', 'invoice')
        .maybeSingle();

      if (invoiceCheckError) {
        console.error('[CancelBooking] Error checking for existing invoice:', invoiceCheckError);
        // Non-critical, continue without credit note
      } else if (existingInvoice) {
        // Invoice exists: Create credit note for full amount (customer doesn't need to pay)
        const originalTotal = Number(booking.total_amount) || 0;

        const { data: creditNoteResult, error: creditNoteError } = await supabase.rpc(
          'rpc_create_invoice',
          {
            p_booking_id: booking_id,
            p_type: 'credit_note',
            p_total_amount: -originalTotal, // Negative: we credit the full booking
            p_correction_amount: 0, // No cancellation fee (no refund = no fee)
            p_invoice_date: null, // Use NOW() (current date for credit note)
          },
        );

        if (creditNoteError) {
          console.error('[CancelBooking] Error creating credit note:', creditNoteError);
          // Non-critical, continue
        } else {
          // Extract invoice_number from RPC result
          creditNote =
            Array.isArray(creditNoteResult) && creditNoteResult.length > 0
              ? creditNoteResult[0]
              : null;
          creditNoteNumber = creditNote?.invoice_number || null;
        }
      } else {
        // No invoice exists: Skip credit note creation
        console.log('[CancelBooking] No invoice found for booking, skipping credit note creation');
      }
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
        cancellation_fee: cancellationFee, // Include cancellation fee in response
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  } catch (error: any) {
    console.error('[CancelBooking] Unexpected error:', error);
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error.message,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    );
  }
});
