// Edge Function: Organizer Booking Detail
// GET /api/organizer/bookings/[id]
// Returns full booking details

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

    if (!dbUser.organisatie_id) {
      return new Response(
        JSON.stringify({ error: { message: 'User has no associated organisation' } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 3: Parse booking_id from URL path
    // =====================================================
    const url = new URL(req.url);
    const pathParts = url.pathname.split('/');
    const bookingId = pathParts[pathParts.length - 1];

    if (!bookingId) {
      return new Response(JSON.stringify({ error: { message: 'Booking ID is required' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    console.log(
      `[BookingDetail] Fetching booking ${bookingId} for organisation ${dbUser.organisatie_id}`,
    );

    // =====================================================
    // Step 4: Get booking with all related data
    // IMPORTANT: room_selection and extras_selection contain price snapshots
    // from the moment of booking. We do NOT fetch prices from room_type_counts
    // or extras_config - we trust the snapshot stored in the bookings table.
    // =====================================================
    const { data: booking, error: bookingError } = await supabase
      .from('bookings')
      .select(
        `
        id,
        booking_number,
        created_at,
        total_amount,
        deposit_amount,
        payment_status,
        booking_status,
        room_selection,
        extras_selection,
        trip:trips!left(
          id,
          reisnaam,
          startdatum,
          einddatum,
          begeleider:guides!trips_begeleider_id_fkey(
            id,
            voornaam,
            achternaam
          )
        ),
        booking_pilgrims(
          id,
          pilgrim_id,
          first_name,
          last_name,
          email,
          phone,
          type,
          person_type_label,
          preferred_roomtype,
          pilgrim:pilgrims!left(
            id,
            email,
            voornaam,
            achternaam
          )
        ),
        booking_notes(
          id,
          note_text,
          attachments,
          created_at,
          updated_at,
          user:users!left(
            id,
            voornaam,
            achternaam
          )
        ),
        booking_payments(
          id,
          amount,
          currency,
          payment_type,
          payment_provider,
          stripe_status,
          stripe_payment_intent_id,
          description,
          payment_link,
          created_at
        )
      `,
      )
      .eq('id', bookingId)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError) {
      console.error(`[BookingDetail] Error fetching booking:`, bookingError);
      return new Response(
        JSON.stringify({ error: { message: `Failed to fetch booking: ${bookingError.message}` } }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    if (!booking) {
      return new Response(JSON.stringify({ error: { message: 'Booking not found' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 404,
      });
    }

    // =====================================================
    // Step 5: Transform data for frontend
    // =====================================================
    // Extract main_booker from booking_pilgrims
    const mainPilgrim =
      booking.booking_pilgrims?.find((bp: any) => bp.type === 'main') ||
      booking.booking_pilgrims?.[0];

    const main_booker = mainPilgrim
      ? {
          first_name: mainPilgrim.first_name || null,
          last_name: mainPilgrim.last_name || null,
          email: mainPilgrim.email || null,
          phone: mainPilgrim.phone || null,
        }
      : null;

    // Transform booking_notes to include author name and attachments
    const notes = (booking.booking_notes || [])
      .map((note: any) => {
        const user = Array.isArray(note.user) ? note.user[0] : note.user;
        return {
          id: note.id,
          note_text: note.note_text,
          attachments: Array.isArray(note.attachments) ? note.attachments : [],
          created_at: note.created_at,
          updated_at: note.updated_at,
          author_name: user
            ? `${user.voornaam || ''} ${user.achternaam || ''}`.trim()
            : 'Onbekende gebruiker',
          author_id: user?.id || null,
        };
      })
      .sort((a: any, b: any) => {
        // Sort by created_at descending (newest first)
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    // Transform guide name
    const guide = booking.trip?.begeleider;
    const guideName = guide ? `${guide.voornaam || ''} ${guide.achternaam || ''}`.trim() : null;

    // Transform payments to ensure payment_link is included
    // Sort by created_at ascending (oldest first)
    const payments = (booking.booking_payments || [])
      .map((p: any) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        payment_type: p.payment_type,
        payment_provider: p.payment_provider,
        stripe_status: p.stripe_status,
        stripe_payment_intent_id: p.stripe_payment_intent_id,
        description: p.description,
        payment_link: p.payment_link || null, // Explicitly include payment_link
        created_at: p.created_at,
      }))
      .sort((a: any, b: any) => {
        // Sort by created_at ascending (oldest first)
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });

    // Debug: Log payment_link data
    if (payments.length > 0) {
      console.log(
        `[BookingDetail] Transformed payments:`,
        JSON.stringify(
          payments.map((p: any) => ({
            id: p.id,
            payment_link: p.payment_link,
            has_payment_link: !!p.payment_link,
          })),
        ),
      );
    }

    // Build response
    // Return room_selection and extras_selection as-is from database (price snapshots)
    const response = {
      booking: {
        id: booking.id,
        booking_number: booking.booking_number,
        created_at: booking.created_at,
        total_amount: booking.total_amount,
        deposit_amount: booking.deposit_amount,
        payment_status: booking.payment_status,
        booking_status: booking.booking_status,
        room_selection: booking.room_selection, // Direct snapshot with unit_price_per_person
        extras_selection: booking.extras_selection, // Direct snapshot with unit_price, price_type, total_price
        main_booker,
        trip: booking.trip
          ? {
              id: booking.trip.id,
              reisnaam: booking.trip.reisnaam,
              startdatum: booking.trip.startdatum,
              einddatum: booking.trip.einddatum,
              guide_name: guideName,
            }
          : null,
        pilgrims: booking.booking_pilgrims || [],
        notes,
        payments: payments, // Use transformed payments array
      },
    };

    console.log(`[BookingDetail] Successfully fetched booking ${bookingId}`);

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });
  } catch (error) {
    console.error('[organizer-booking-detail] Unexpected error:', error);
    return new Response(
      JSON.stringify({ error: { message: error.message || 'Internal server error' } }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
