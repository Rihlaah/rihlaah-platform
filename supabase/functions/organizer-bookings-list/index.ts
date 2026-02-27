// Edge Function: Organizer Bookings List
// GET /api/organizer/bookings
// Returns list of bookings for authenticated organizer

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

  if (req.method !== 'GET') {
    return new Response(JSON.stringify({ error: { message: 'Method not allowed' } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 405,
    });
  }

  try {
    // Initialize Supabase client with service role
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // =====================================================
    // Step 1: Validate authentication
    // =====================================================
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - No authorization token found' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - Invalid or expired token' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    // =====================================================
    // Step 2: Get user's organisation_id
    // =====================================================
    const { data: dbUser, error: dbError } = await supabase
      .from('users')
      .select('id, organisatie_id, role')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return new Response(
        JSON.stringify({ error: { message: 'Unauthorized - User not found in database' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 401,
        },
      );
    }

    // =====================================================
    // DEBUG: Log user information
    // =====================================================
    console.log(`[BookingList] Auth User ID: ${user.id}`);
    console.log(`[BookingList] DB User:`, JSON.stringify(dbUser, null, 2));
    console.log(`[BookingList] DB User Org ID: ${dbUser?.organisatie_id}`);

    if (!dbUser?.organisatie_id) {
      console.error(`[BookingList] ERROR: User has no organisation_id`);
      return new Response(
        JSON.stringify({ error: { message: 'User has no associated organisation' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 3: Parse query parameters for search/filtering
    // =====================================================
    const url = new URL(req.url);
    const searchQuery = url.searchParams.get('search') || '';
    const bookingStatus = url.searchParams.get('booking_status');
    const paymentStatus = url.searchParams.get('payment_status');
    const tripId = url.searchParams.get('trip_id');

    console.log(`[BookingList] Query params:`, {
      searchQuery,
      bookingStatus,
      paymentStatus,
      tripId,
    });

    // =====================================================
    // TEST 1: Simpele query zonder joins
    // =====================================================
    console.log(`[BookingList] TEST 1: Simple query without joins`);
    console.log(`[BookingList] Filtering on organisation_id: ${dbUser.organisatie_id}`);

    const {
      data: simpleData,
      error: simpleError,
      count,
    } = await supabase
      .from('bookings')
      .select('id, organisation_id, booking_number', { count: 'exact' })
      .eq('organisation_id', dbUser.organisatie_id);

    console.log(`[BookingList] Simple Query Count: ${count}`);
    console.log(
      `[BookingList] Simple Query Error:`,
      simpleError ? JSON.stringify(simpleError, null, 2) : null,
    );
    console.log(`[BookingList] Simple Query Data (first 3):`, simpleData?.slice(0, 3));

    if (simpleError) {
      console.error(`[BookingList] Simple query failed:`, simpleError);
      return new Response(
        JSON.stringify({
          error: {
            message: `DB Error: ${simpleError.message}`,
            details: simpleError,
            debug: {
              organisation_id: dbUser.organisatie_id,
              query_type: 'simple',
            },
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (!simpleData || simpleData.length === 0) {
      console.warn(`[BookingList] WARNING: Simple query returned 0 results`);
      console.warn(
        `[BookingList] This means no bookings exist for organisation_id: ${dbUser.organisatie_id}`,
      );
    }

    // =====================================================
    // TEST 2: Volledige query met joins
    // =====================================================
    console.log(`[BookingList] TEST 2: Full query with joins`);

    let query = supabase
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        booking_status,
        payment_status,
        created_at,
        total_amount,
        deposit_amount,
        trip:trips!left(
          id,
          reisnaam
        ),
        booking_pilgrims(
          first_name,
          last_name,
          type
        )
      `,
      )
      .eq('organisation_id', dbUser.organisatie_id)
      .order('created_at', { ascending: false });

    // Apply filters
    if (bookingStatus) {
      query = query.eq('booking_status', bookingStatus);
      console.log(`[BookingList] Applied filter: booking_status = ${bookingStatus}`);
    }

    if (paymentStatus) {
      query = query.eq('payment_status', paymentStatus);
      console.log(`[BookingList] Applied filter: payment_status = ${paymentStatus}`);
    }

    if (tripId) {
      query = query.eq('trip_id', tripId);
      console.log(`[BookingList] Applied filter: trip_id = ${tripId}`);
    }

    // Note: We don't apply search filter here - we'll filter after transforming the data
    // This allows us to search in both booking_number and main_booker name

    const { data: rawBookings, error: bookingsError } = await query;

    if (bookingsError) {
      console.error(`[BookingList] Full Query Error:`, JSON.stringify(bookingsError, null, 2));
      return new Response(
        JSON.stringify({
          error: {
            message: `Join Error: ${bookingsError.message}`,
            details: bookingsError,
            debug: {
              organisation_id: dbUser.organisatie_id,
              query_type: 'full_with_joins',
            },
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    console.log(`[BookingList] Full Query Found: ${rawBookings?.length || 0} raw bookings`);
    if (rawBookings && rawBookings.length > 0) {
      console.log(
        `[BookingList] First raw booking sample:`,
        JSON.stringify(rawBookings[0], null, 2),
      );
    }

    // =====================================================
    // Transform data: Extract main_booker from booking_pilgrims
    // =====================================================
    console.log(`[BookingList] Transforming data to extract main_booker from booking_pilgrims`);

    const bookings = (rawBookings || []).map((booking: any) => {
      // Find main pilgrim from booking_pilgrims array
      // First try to find one with type === 'main'
      let mainPilgrim = booking.booking_pilgrims?.find((bp: any) => bp.type === 'main');

      // If no 'main' type found, use the first one
      if (!mainPilgrim && booking.booking_pilgrims && booking.booking_pilgrims.length > 0) {
        mainPilgrim = booking.booking_pilgrims[0];
      }

      // Create main_booker object (trim whitespace)
      const main_booker = mainPilgrim
        ? {
            first_name: (mainPilgrim.first_name || '').trim() || null,
            last_name: (mainPilgrim.last_name || '').trim() || null,
          }
        : null;

      // Return booking with main_booker and without booking_pilgrims array
      const { booking_pilgrims, ...bookingWithoutPilgrims } = booking;

      return {
        ...bookingWithoutPilgrims,
        main_booker,
      };
    });

    console.log(`[BookingList] Transformed ${bookings.length} bookings`);

    // =====================================================
    // Step 4: Filter by search query (booking_number and main_booker name)
    // =====================================================
    let filteredBookings = bookings || [];

    if (searchQuery && bookings && bookings.length > 0) {
      const searchLower = searchQuery.toLowerCase().trim();
      console.log(`[BookingList] Searching for: "${searchLower}" in ${bookings.length} bookings`);

      filteredBookings = bookings.filter((booking: any) => {
        // Check booking_number (partial match)
        if (booking.booking_number) {
          const bookingNumberLower = booking.booking_number.toLowerCase();
          if (bookingNumberLower.includes(searchLower)) {
            return true;
          }
        }

        // Check main_booker name (as displayed in UI: "first_name last_name")
        if (booking.main_booker) {
          const firstName = (booking.main_booker.first_name || '').trim();
          const lastName = (booking.main_booker.last_name || '').trim();

          // Skip placeholder values
          if (firstName === 'Mede-reiziger' || lastName === '(Nog invullen)') {
            return false;
          }

          // Build full name exactly as displayed in UI
          const fullName = `${firstName} ${lastName}`.trim().toLowerCase();

          // Check if search term is in full name (partial match)
          if (fullName.includes(searchLower)) {
            return true;
          }

          // Also check individual parts for better matching
          if (firstName.toLowerCase().includes(searchLower)) {
            return true;
          }
          if (lastName.toLowerCase().includes(searchLower)) {
            return true;
          }
        }

        return false;
      });

      console.log(
        `[BookingList] Search results: ${filteredBookings.length} bookings matched out of ${bookings.length}`,
      );
    } else if (searchQuery && (!bookings || bookings.length === 0)) {
      console.log(`[BookingList] ⚠ No bookings to filter (bookings array is empty)`);
    }

    // =====================================================
    // Step 5: Return bookings list
    // =====================================================
    console.log(`[BookingList] Returning ${filteredBookings.length} filtered bookings`);
    console.log(`[BookingList] Summary:`, {
      simple_query_count: count,
      full_query_count: bookings?.length || 0,
      filtered_count: filteredBookings.length,
      organisation_id: dbUser.organisatie_id,
    });

    return new Response(JSON.stringify({ bookings: filteredBookings }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    console.error('[organizer-bookings-list] Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: { message: error.message || 'Internal server error' } }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
