// Edge Function: Cron Reminders
// POST /functions/v1/cron-reminders
// Sends reminder emails for profile completion tokens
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
      console.error('[CronReminders] CRON_SECRET not configured');
      return new Response(JSON.stringify({ error: { message: 'Server configuration error' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      });
    }

    const expectedAuth = `Bearer ${expectedSecret}`;

    if (!authHeader || authHeader !== expectedAuth) {
      console.error('[CronReminders] Unauthorized: Invalid or missing Authorization header');
      return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    console.log('[CronReminders] Security check passed, processing reminders...');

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
      console.error('[CronReminders] ADMIN_SECRET not configured — cannot send reminder emails');
      return new Response(JSON.stringify({ error: 'ADMIN_SECRET not configured' }), {
        status: 500,
      });
    }

    // =====================================================
    // Step 1: Fetch tokens that need reminders
    // =====================================================
    const now = new Date();
    const nowISO = now.toISOString();

    // Calculate time thresholds
    const hours24FromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const hours48FromNow = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    const days7Ago = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const days14Ago = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

    console.log(
      "[CronReminders] Fetching tokens with used_at IS NULL and booking_status = 'confirmed'",
    );

    // Fetch tokens with unused tokens and confirmed bookings
    const { data: tokens, error: tokensError } = await supabase
      .from('booking_completion_tokens')
      .select(
        `
        id,
        booking_id,
        token,
        expires_at,
        created_at,
        reminder_24h_sent,
        reminder_48h_sent,
        reminder_14d_sent,
        reminder_7d_sent,
        bookings!inner(
          id,
          booking_status,
          booking_number,
          organisation_id,
          booking_pilgrims!inner(
            id,
            first_name,
            last_name,
            email,
            type
          )
        )
      `,
      )
      .is('used_at', null)
      .eq('bookings.booking_status', 'confirmed');

    if (tokensError) {
      console.error('[CronReminders] Error fetching tokens:', tokensError);
      return new Response(
        JSON.stringify({
          error: { message: 'Failed to fetch tokens', details: tokensError.message },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (!tokens || tokens.length === 0) {
      console.log('[CronReminders] No tokens found that need reminders');
      return new Response(
        JSON.stringify({ success: true, message: 'No reminders to send', count: 0 }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    console.log(`[CronReminders] Found ${tokens.length} tokens to check`);

    // =====================================================
    // Step 2: Process each token and determine action
    // =====================================================
    const remindersToSend: Array<{
      tokenId: string;
      token: string;
      bookingId: string;
      bookingNumber: string;
      organisationId: string;
      customerEmail: string;
      customerName: string;
      expiresAt: string;
      reminderType: '24h' | '48h' | '14d' | '7d';
      expiresInHours: number;
    }> = [];

    for (const tokenRecord of tokens) {
      const expiresAt = new Date(tokenRecord.expires_at);
      const createdAt = new Date(tokenRecord.created_at);
      const expiresInHours = (expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60);

      // Get main booker
      const mainBooker = tokenRecord.bookings?.booking_pilgrims?.find(
        (p: any) => p.type === 'main',
      );

      if (!mainBooker || !mainBooker.email) {
        console.warn(`[CronReminders] Token ${tokenRecord.id} has no main booker email, skipping`);
        continue;
      }

      const customerName =
        mainBooker.first_name && mainBooker.last_name
          ? `${mainBooker.first_name} ${mainBooker.last_name}`
          : mainBooker.first_name || 'Geachte klant';

      // Get booking number
      const bookingNumber = tokenRecord.bookings?.booking_number || 'ONBEKEND';

      // Priority: 24h > 48h > 14d > 7d
      // Check 24h first (most urgent)
      if (expiresInHours <= 24 && !tokenRecord.reminder_24h_sent) {
        remindersToSend.push({
          tokenId: tokenRecord.id,
          token: tokenRecord.token,
          bookingId: tokenRecord.booking_id,
          bookingNumber,
          organisationId: tokenRecord.bookings.organisation_id,
          customerEmail: mainBooker.email,
          customerName,
          expiresAt: tokenRecord.expires_at,
          reminderType: '24h',
          expiresInHours,
        });
        continue; // Only send one reminder per token
      }

      // Check 48h
      if (expiresInHours <= 48 && !tokenRecord.reminder_48h_sent) {
        remindersToSend.push({
          tokenId: tokenRecord.id,
          token: tokenRecord.token,
          bookingId: tokenRecord.booking_id,
          bookingNumber,
          organisationId: tokenRecord.bookings.organisation_id,
          customerEmail: mainBooker.email,
          customerName,
          expiresAt: tokenRecord.expires_at,
          reminderType: '48h',
          expiresInHours,
        });
        continue;
      }

      // Check 14d
      if (createdAt < days14Ago && !tokenRecord.reminder_14d_sent) {
        remindersToSend.push({
          tokenId: tokenRecord.id,
          token: tokenRecord.token,
          bookingId: tokenRecord.booking_id,
          bookingNumber,
          organisationId: tokenRecord.bookings.organisation_id,
          customerEmail: mainBooker.email,
          customerName,
          expiresAt: tokenRecord.expires_at,
          reminderType: '14d',
          expiresInHours,
        });
        continue;
      }

      // Check 7d
      if (createdAt < days7Ago && !tokenRecord.reminder_7d_sent) {
        remindersToSend.push({
          tokenId: tokenRecord.id,
          token: tokenRecord.token,
          bookingId: tokenRecord.booking_id,
          bookingNumber,
          organisationId: tokenRecord.bookings.organisation_id,
          customerEmail: mainBooker.email,
          customerName,
          expiresAt: tokenRecord.expires_at,
          reminderType: '7d',
          expiresInHours,
        });
        continue;
      }
    }

    console.log(`[CronReminders] Found ${remindersToSend.length} reminders to send`);

    if (remindersToSend.length === 0) {
      return new Response(
        JSON.stringify({ success: true, message: 'No reminders to send', count: 0 }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    // =====================================================
    // Step 3: Send reminders (serial with delay)
    // =====================================================
    const results: Array<{
      success: boolean;
      reminderType: string;
      email: string;
      error?: string;
    }> = [];

    for (const [index, reminder] of remindersToSend.entries()) {
      try {
        console.log(
          `[CronReminders] Sending email ${index + 1}/${remindersToSend.length} to ${reminder.customerEmail}`,
        );

        const completionLink = `${siteUrl}/booking/complete-profile?token=${reminder.token}`;
        const apiUrl = `${siteUrl}/api/internal/send-profile-reminder`;

        console.log(
          `[CronReminders] Sending ${reminder.reminderType} reminder to ${reminder.customerEmail}`,
        );

        const emailResponse = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-admin-secret': adminSecret,
          },
          body: JSON.stringify({
            tokenId: reminder.tokenId,
            customerEmail: reminder.customerEmail,
            customerName: reminder.customerName,
            bookingNumber: reminder.bookingNumber,
            completionLink,
            expiresInHours: reminder.expiresInHours,
            organisationId: reminder.organisationId,
          }),
        });

        if (!emailResponse.ok) {
          const errorText = await emailResponse.text();
          throw new Error(`Email API returned ${emailResponse.status}: ${errorText}`);
        }

        // Update reminder flag in database
        const updateField = `reminder_${reminder.reminderType}_sent`;
        const { error: updateError } = await supabase
          .from('booking_completion_tokens')
          .update({ [updateField]: true })
          .eq('id', reminder.tokenId);

        if (updateError) {
          console.error(
            `[CronReminders] Failed to update ${updateField} for token ${reminder.tokenId}:`,
            updateError,
          );
          // Don't throw - email was sent, just logging failed
        }

        console.log(
          `[CronReminders] ✅ ${reminder.reminderType} reminder sent successfully to ${reminder.customerEmail}`,
        );
        results.push({
          success: true,
          reminderType: reminder.reminderType,
          email: reminder.customerEmail,
        });
      } catch (error: any) {
        console.error(
          `[CronReminders] ❌ Failed to send ${reminder.reminderType} reminder to ${reminder.customerEmail}:`,
          error,
        );
        results.push({
          success: false,
          reminderType: reminder.reminderType,
          email: reminder.customerEmail,
          error: error.message,
        });
      }

      // Rate limit delay: wait 2 seconds before sending next email (max 2 per second)
      if (index < remindersToSend.length - 1) {
        console.log(`[CronReminders] Waiting 2 seconds before sending next mail...`);
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    // Count successes and failures
    const successful = results.filter((r) => r.success).length;
    const failed = results.length - successful;

    console.log(`[CronReminders] Completed: ${successful} successful, ${failed} failed`);

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processed ${remindersToSend.length} reminders`,
        sent: successful,
        failed,
        results: results,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );
  } catch (error: any) {
    console.error('[CronReminders] Unexpected error:', error);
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
