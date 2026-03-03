// Edge Function: Check Abandoned Bookings
// POST /functions/v1/check-abandoned-bookings
// Checks for bookings that were started but not completed within 10 minutes
// Triggered by GitHub Actions cron job (every 10 minutes)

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
    const expectedSecret = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!expectedSecret) {
      console.error('[CheckAbandonedBookings] SUPABASE_SERVICE_ROLE_KEY not configured');
      return new Response(
        JSON.stringify({
          error: { message: 'Server configuration error - Service Key not configured' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    const expectedAuth = `Bearer ${expectedSecret}`;

    if (!authHeader || authHeader !== expectedAuth) {
      console.error(
        '[CheckAbandonedBookings] Unauthorized: Invalid or missing Authorization header',
      );
      return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 401,
      });
    }

    console.log(
      '[CheckAbandonedBookings] Security check passed, starting abandoned bookings check...',
    );

    // Initialize Supabase admin client
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Configure client with explicit headers for service_role authentication
    // Both 'apikey' and 'Authorization' headers are required for Supabase API calls
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      global: {
        headers: {
          apikey: supabaseServiceKey,
          Authorization: `Bearer ${supabaseServiceKey}`,
        },
      },
    });

    // Calculate time range: bookings created between (now - 24 hours) and (now - 10 minutes)
    const now = new Date();
    const twentyFourHoursAgo = new Date(now);
    twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

    const tenMinutesAgo = new Date(now);
    tenMinutesAgo.setMinutes(tenMinutesAgo.getMinutes() - 10);

    console.log(
      `[CheckAbandonedBookings] Looking for bookings created between ${twentyFourHoursAgo.toISOString()} and ${tenMinutesAgo.toISOString()}`,
    );

    // Fetch abandoned bookings
    const { data: bookings, error: bookingsError } = await supabaseAdmin
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        organisation_id,
        trip_id,
        created_at
      `,
      )
      .eq('booking_status', 'pending')
      .eq('payment_status', 'unpaid')
      .gte('created_at', twentyFourHoursAgo.toISOString())
      .lte('created_at', tenMinutesAgo.toISOString());

    if (bookingsError) {
      console.error('[CheckAbandonedBookings] Error fetching bookings:', bookingsError);
      return new Response(
        JSON.stringify({
          success: false,
          error: bookingsError.message,
          alertsCreated: 0,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (!bookings || bookings.length === 0) {
      console.log('[CheckAbandonedBookings] No abandoned bookings found');
      return new Response(
        JSON.stringify({
          success: true,
          message: 'No abandoned bookings found',
          alertsCreated: 0,
          checked: 0,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    }

    console.log(`[CheckAbandonedBookings] Found ${bookings.length} abandoned bookings`);

    let alertsCreated = 0;
    let alertsSkipped = 0;

    // Process each booking
    for (const booking of bookings) {
      try {
        // Check if there's already an open alert for this booking
        const { data: existingAlert, error: checkError } = await supabaseAdmin
          .from('org_alerts')
          .select('id')
          .eq('booking_id', booking.id)
          .eq('title', 'Betaling niet afgerond')
          .eq('is_resolved', false)
          .maybeSingle();

        if (checkError) {
          console.error(
            `[CheckAbandonedBookings] Error checking existing alert for booking ${booking.id}:`,
            checkError,
          );
          continue;
        }

        // If there's already an open alert, skip (don't create duplicate)
        if (existingAlert) {
          console.log(
            `[CheckAbandonedBookings] Open alert already exists for booking ${booking.id}, skipping`,
          );
          alertsSkipped++;
          continue;
        }

        // Create alert
        const { error: insertError } = await supabaseAdmin.from('org_alerts').insert({
          organisatie_id: booking.organisation_id,
          trip_id: booking.trip_id,
          booking_id: booking.id,
          category: 'payment_failed',
          urgency: 'hoog',
          title: 'Betaling niet afgerond',
          message: `Boeking ${booking.booking_number} is gestart maar na 10 minuten nog niet betaald. Neem contact op met de klant.`,
          action_link: `/dashboard/organisator/boekingen/${booking.id}`,
          is_resolved: false,
        });

        if (insertError) {
          console.error(
            `[CheckAbandonedBookings] Error creating alert for booking ${booking.id}:`,
            insertError,
          );
          continue;
        }

        console.log(
          `[CheckAbandonedBookings] ✅ Alert created for booking ${booking.booking_number} (${booking.id})`,
        );
        alertsCreated++;
      } catch (error: any) {
        console.error(`[CheckAbandonedBookings] Error processing booking ${booking.id}:`, error);
        continue;
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processed ${bookings.length} abandoned bookings`,
        alertsCreated,
        alertsSkipped,
        checked: bookings.length,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );
  } catch (error: any) {
    console.error('[CheckAbandonedBookings] Unexpected error:', error);
    return new Response(
      JSON.stringify({
        error: 'Internal server error',
        details: error.message,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
