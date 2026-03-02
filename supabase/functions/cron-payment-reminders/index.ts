// Edge Function: Cron Payment Reminders
// POST /functions/v1/cron-payment-reminders
// Sends payment reminder emails for bookings 14 days before trip start
// Triggered by GitHub Actions cron job

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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
    // =====================================================
    // SECURITY CHECK: Verify Authorization header
    // =====================================================
    const authHeader = req.headers.get('Authorization');
    const expectedSecret = Deno.env.get('CRON_SECRET');

    if (!expectedSecret) {
      console.error('[CronPaymentReminders] CRON_SECRET not configured');
      return new Response(JSON.stringify({ error: { message: 'Server configuration error' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      });
    }

    const expectedAuth = `Bearer ${expectedSecret}`;

    if (!authHeader || authHeader !== expectedAuth) {
      console.error('[CronPaymentReminders] Unauthorized: Invalid or missing Authorization header');
      return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    console.log('[CronPaymentReminders] Security check passed, processing payment reminders...');

    // Initialize Supabase client with explicit headers for service_role authentication
    // Both 'apikey' and 'Authorization' headers are required for Supabase API calls
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
      {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
        global: {
          headers: {
            apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
            Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!}`,
          },
        },
      },
    );

    const siteUrl =
      Deno.env.get('SITE_URL') || Deno.env.get('NEXT_PUBLIC_SITE_URL') || 'https://app.rihlaah.com';
    const adminSecret = Deno.env.get('ADMIN_SECRET');
    if (!adminSecret) {
      console.error(
        '[CronPaymentReminders] ADMIN_SECRET not configured — cannot send reminder emails',
      );
      return new Response(JSON.stringify({ error: 'ADMIN_SECRET not configured' }), {
        status: 500,
      });
    }

    // =====================================================
    // Step 1: Calculate target date (14 days from now)
    // =====================================================
    const now = new Date();
    const targetDate = new Date(now);
    targetDate.setDate(targetDate.getDate() + 14);

    // Set to start of day for comparison
    targetDate.setHours(0, 0, 0, 0);
    const targetDateStart = targetDate.toISOString().split('T')[0]; // YYYY-MM-DD

    // Also get end of day for comparison
    const targetDateEnd = new Date(targetDate);
    targetDateEnd.setHours(23, 59, 59, 999);
    const targetDateEndISO = targetDateEnd.toISOString();

    console.log(`[CronPaymentReminders] Looking for trips starting on: ${targetDateStart}`);

    // =====================================================
    // Step 2: Fetch bookings that need payment reminders
    // =====================================================
    // Note: We need to filter on trips.startdatum, but Supabase doesn't support
    // filtering on nested relations directly. We'll fetch all eligible bookings
    // and filter in JavaScript, or use a more complex query.
    const { data: bookings, error: bookingsError } = await supabase
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        total_amount,
        organisation_id,
        trip:trips!inner(
          id,
          reisnaam,
          startdatum
        ),
        booking_pilgrims!inner(
          id,
          first_name,
          last_name,
          email,
          type
        )
      `,
      )
      .eq('booking_status', 'confirmed')
      .neq('payment_status', 'paid')
      .eq('payment_reminder_sent', false);

    // Filter bookings where trip.startdatum matches target date (14 days from now)
    const filteredBookings =
      bookings?.filter((booking: any) => {
        if (!booking.trip?.startdatum) {
          return false;
        }
        const tripStartDate = new Date(booking.trip.startdatum);
        tripStartDate.setHours(0, 0, 0, 0);
        const targetDateOnly = new Date(targetDate);
        targetDateOnly.setHours(0, 0, 0, 0);
        return tripStartDate.getTime() === targetDateOnly.getTime();
      }) || [];

    if (bookingsError) {
      console.error('[CronPaymentReminders] Error fetching bookings:', bookingsError);
      return new Response(
        JSON.stringify({
          error: { message: 'Failed to fetch bookings', details: bookingsError.message },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (bookingsError) {
      console.error('[CronPaymentReminders] Error fetching bookings:', bookingsError);
      return new Response(
        JSON.stringify({
          error: { message: 'Failed to fetch bookings', details: bookingsError.message },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (!filteredBookings || filteredBookings.length === 0) {
      console.log(
        '[CronPaymentReminders] No bookings found that need payment reminders for trips starting on ' +
          targetDateStart,
      );
      return new Response(
        JSON.stringify({ success: true, message: 'No payment reminders to send', count: 0 }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    console.log(
      `[CronPaymentReminders] Found ${filteredBookings.length} bookings to check for trips starting on ${targetDateStart}`,
    );

    // =====================================================
    // Step 3: Process each booking and calculate outstanding balance
    // =====================================================
    const remindersToSend: Array<{
      bookingId: string;
      bookingNumber: string;
      tripName: string;
      startDate: string;
      organisationId: string;
      customerEmail: string;
      customerName: string;
      outstandingBalance: number;
    }> = [];

    for (const booking of filteredBookings) {
      // Get main booker
      const mainBooker = booking.booking_pilgrims?.find((p: any) => p.type === 'main');

      if (!mainBooker || !mainBooker.email) {
        console.warn(
          `[CronPaymentReminders] Booking ${booking.id} has no main booker email, skipping`,
        );
        continue;
      }

      const customerName =
        mainBooker.first_name && mainBooker.last_name
          ? `${mainBooker.first_name} ${mainBooker.last_name}`
          : mainBooker.first_name || 'Geachte klant';

      // Calculate outstanding balance
      // Get all successful payments for this booking
      const { data: payments, error: paymentsError } = await supabase
        .from('booking_payments')
        .select('amount, stripe_status, payment_provider')
        .eq('booking_id', booking.id)
        .or(
          'stripe_status.in.(paid,succeeded),payment_provider.eq.cash,payment_provider.eq.contant',
        );

      if (paymentsError) {
        console.warn(
          `[CronPaymentReminders] Error fetching payments for booking ${booking.id}:`,
          paymentsError,
        );
        // Continue with total_amount as outstanding (assume no payments)
      }

      // Calculate total paid amount
      const totalPaid = (payments || []).reduce((sum, payment) => {
        return sum + (Number(payment.amount) || 0);
      }, 0);

      // Calculate outstanding balance
      const totalAmount = Number(booking.total_amount) || 0;
      const outstandingBalance = Math.max(0, totalAmount - totalPaid);

      // Check: If outstandingBalance <= 0, skip and mark as sent (to prevent re-checking)
      if (outstandingBalance <= 0) {
        console.log(
          `[CronPaymentReminders] Booking ${booking.id} has no outstanding balance, marking reminder as sent`,
        );
        await supabase
          .from('bookings')
          .update({ payment_reminder_sent: true })
          .eq('id', booking.id);
        continue;
      }

      // Format start date
      const startDate = booking.trip?.startdatum
        ? new Date(booking.trip.startdatum).toLocaleDateString('nl-NL', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
          })
        : 'Niet opgegeven';

      remindersToSend.push({
        bookingId: booking.id,
        bookingNumber: booking.booking_number,
        tripName: booking.trip?.reisnaam || 'Reis',
        startDate,
        organisationId: booking.organisation_id,
        customerEmail: mainBooker.email,
        customerName,
        outstandingBalance,
      });
    }

    console.log(`[CronPaymentReminders] Found ${remindersToSend.length} payment reminders to send`);

    if (remindersToSend.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'No payment reminders to send', count: 0 }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    // =====================================================
    // Step 4: Send reminders (SEQUENTIAL with delay)
    // =====================================================
    const results: Array<{
      success: boolean;
      bookingNumber: string;
      email: string;
      error?: string;
    }> = [];

    // Helper function for delay
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    console.log(
      `[CronPaymentReminders] Starting sequential sending for ${remindersToSend.length} reminders...`,
    );

    for (const [index, reminder] of remindersToSend.entries()) {
      try {
        const apiUrl = `${siteUrl}/api/internal/send-payment-reminder`;

        console.log(
          `[CronPaymentReminders] (${index + 1}/${remindersToSend.length}) Sending to ${reminder.customerEmail}...`,
        );

        const emailResponse = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-secret': adminSecret,
          },
          body: JSON.stringify({
            bookingId: reminder.bookingId,
            customerEmail: reminder.customerEmail,
            customerName: reminder.customerName,
            bookingNumber: reminder.bookingNumber,
            tripName: reminder.tripName,
            startDate: reminder.startDate,
            outstandingBalance: reminder.outstandingBalance,
            organisationId: reminder.organisationId,
          }),
        });

        if (!emailResponse.ok) {
          const errorText = await emailResponse.text();
          throw new Error(`Email API returned ${emailResponse.status}: ${errorText}`);
        }

        // Update DB only if email sent successfully
        const { error: updateError } = await supabase
          .from('bookings')
          .update({ payment_reminder_sent: true })
          .eq('id', reminder.bookingId);

        if (updateError) {
          console.error(
            `[CronPaymentReminders] Email sent but DB update failed for ${reminder.bookingId}:`,
            updateError,
          );
        }

        console.log(`[CronPaymentReminders] ✅ Sent successfully`);
        results.push({
          success: true,
          bookingNumber: reminder.bookingNumber,
          email: reminder.customerEmail,
        });
      } catch (error: any) {
        console.error(
          `[CronPaymentReminders] ❌ Failed for ${reminder.bookingNumber}:`,
          error.message,
        );
        results.push({
          success: false,
          bookingNumber: reminder.bookingNumber,
          email: reminder.customerEmail,
          error: error.message,
        });
      }

      // Wait 1 second between emails to respect Resend rate limits
      if (index < remindersToSend.length - 1) {
        await sleep(1000);
      }
    }

    // Count successes and failures based on the new results array
    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    console.log(`[CronPaymentReminders] Completed: ${successful} successful, ${failed} failed`);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processed ${remindersToSend.length} payment reminders`,
        sent: successful,
        failed,
        results,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );
  } catch (error: any) {
    console.error('[CronPaymentReminders] Unexpected error:', error);
    return new Response(
      JSON.stringify({
        error: { message: 'Internal server error', details: error.message },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
