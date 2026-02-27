// Edge Function: Organizer Trip Booking Settings
// POST /api/organizer/trips/[trip_id]/booking-settings
// Create/update trip booking settings and room type prices

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import { TripBookingSettingsInputSchema } from '../_shared/booking/booking.schemas.ts';
import { getTripWithValidation } from '../_shared/db/booking.queries.ts';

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

    // Check if user is organisator or admin
    const userRoles = Array.isArray(dbUser.role) ? dbUser.role : [dbUser.role];
    const hasPermission = userRoles.some(
      (role: string) => role === 'organisator' || role === 'admin',
    );

    if (!hasPermission) {
      return new Response(
        JSON.stringify({
          error: { message: 'Unauthorized - Organisator or admin access required' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 3: Parse trip_id from URL path
    // =====================================================
    const url = new URL(req.url);
    const pathSegments = url.pathname.split('/').filter((s) => s.length > 0);

    // Expected path: /api/organizer/trips/[trip_id]/booking-settings
    // Or: /organizer-trip-booking-settings?trip_id=...
    let tripId: string | null = null;

    // Try to get trip_id from path segments
    const tripIndex = pathSegments.indexOf('trips');
    if (tripIndex !== -1 && pathSegments[tripIndex + 1]) {
      tripId = pathSegments[tripIndex + 1];
    }

    // Fallback: try query parameter
    if (!tripId) {
      tripId = url.searchParams.get('trip_id');
    }

    // Parse body once (we'll use it later for validation)
    const body = await req.json();

    // Fallback: try from body (for testing)
    if (!tripId && body.trip_id) {
      tripId = body.trip_id;
    }

    if (!tripId) {
      return new Response(
        JSON.stringify({
          error: { message: 'trip_id is required (in URL path or query parameter)' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // Validate trip_id is a valid UUID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(tripId)) {
      return new Response(JSON.stringify({ error: { message: 'trip_id must be a valid UUID' } }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      });
    }

    // =====================================================
    // Step 4: Validate trip belongs to user's organisation
    // =====================================================
    try {
      await getTripWithValidation(supabase, tripId, dbUser.organisatie_id);
    } catch (tripError) {
      return new Response(
        JSON.stringify({
          error: {
            message: tripError.message || 'Trip not found or does not belong to your organisation',
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404,
        },
      );
    }

    // =====================================================
    // Step 5: Parse and validate input
    // =====================================================
    // Remove trip_id from body if it exists (we already have it from URL)
    const { trip_id: _, ...bodyWithoutTripId } = body;
    const validated = TripBookingSettingsInputSchema.parse(bodyWithoutTripId);

    // =====================================================
    // Step 6: Prepare data for UPSERT on trip_booking_settings
    // =====================================================
    const updateData: any = {
      trip_id: tripId,
      updated_at: new Date().toISOString(),
    };

    // Add only fields that are provided (not undefined)
    if (validated.use_organisation_branding !== undefined) {
      updateData.use_organisation_branding = validated.use_organisation_branding;
    }
    if (validated.persons_config_override !== undefined) {
      updateData.persons_config_override = validated.persons_config_override;
    }
    if (validated.roomtypes_config_override !== undefined) {
      updateData.roomtypes_config_override = validated.roomtypes_config_override;
    }
    if (validated.extras_config_override !== undefined) {
      updateData.extras_config_override = validated.extras_config_override;
    }
    if (validated.deposit_enabled !== undefined) {
      updateData.deposit_enabled = validated.deposit_enabled;
    }
    if (validated.deposit_percentage !== undefined) {
      updateData.deposit_percentage = validated.deposit_percentage;
    }
    if (validated.payment_providers !== undefined) {
      updateData.payment_providers = validated.payment_providers;
    }
    if (validated.modal_config_override !== undefined) {
      updateData.modal_config_override = validated.modal_config_override;
    }
    if (validated.longinfo_override !== undefined) {
      updateData.longinfo_override = validated.longinfo_override;
    }
    if (validated.faq !== undefined) {
      updateData.faq = validated.faq;
    }
    if (validated.enable_booking_url !== undefined) {
      updateData.enable_booking_url = validated.enable_booking_url;
    }
    if (validated.trip_is_bookable !== undefined) {
      updateData.trip_is_bookable = validated.trip_is_bookable;
    }
    if (validated.is_sold_out !== undefined) {
      updateData.is_sold_out = validated.is_sold_out;
    }

    // =====================================================
    // Step 7: UPSERT trip_booking_settings
    // =====================================================
    const { data: savedSettings, error: upsertError } = await supabase
      .from('trip_booking_settings')
      .upsert(updateData, {
        onConflict: 'trip_id',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (upsertError) {
      console.error('Error upserting trip booking settings:', upsertError);
      return new Response(
        JSON.stringify({
          error: {
            message: 'Failed to save trip booking settings',
            details: upsertError.message,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    // =====================================================
    // Step 8: Update room_type_counts if room_types provided
    // =====================================================
    const updatedRoomTypes: any[] = [];

    if (validated.room_types && validated.room_types.length > 0) {
      // First, get all accommodation IDs for this trip
      // Note: trip_accommodations.id is the accommodation_id referenced by room_type_counts
      const { data: tripAccommodations, error: accommodationsError } = await supabase
        .from('trip_accommodations')
        .select('id')
        .eq('trip_id', tripId);

      if (accommodationsError) {
        console.error('Error fetching trip accommodations:', accommodationsError);
        return new Response(
          JSON.stringify({
            error: {
              message: 'Failed to fetch trip accommodations',
              details: accommodationsError.message,
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500,
          },
        );
      }

      const accommodationIds = tripAccommodations?.map((a: any) => a.id) || [];

      console.log(
        `Found ${accommodationIds.length} accommodations for trip ${tripId}:`,
        accommodationIds,
      );

      if (accommodationIds.length === 0) {
        return new Response(
          JSON.stringify({
            error: {
              message:
                'Trip has no accommodations. Please add accommodations before updating room types.',
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400,
          },
        );
      }

      for (const roomType of validated.room_types) {
        // Verify that this room_type_count belongs to one of the trip's accommodations
        // Also get current count value for conditional update
        const { data: roomTypeData, error: roomTypeCheckError } = await supabase
          .from('room_type_counts')
          .select('id, accommodation_id, count')
          .eq('id', roomType.id)
          .in('accommodation_id', accommodationIds)
          .single();

        if (roomTypeCheckError || !roomTypeData) {
          console.error(
            `Room type ${roomType.id} does not belong to this trip's accommodations`,
            roomTypeCheckError,
          );
          updatedRoomTypes.push({
            id: roomType.id,
            error: "Room type does not belong to this trip's accommodations",
          });
          continue;
        }

        // Prepare update data for this room type
        const roomTypeUpdate: any = {
          updated_at: new Date().toISOString(),
        };

        // Update price_per_person if provided (including 0)
        if (roomType.price_per_person !== undefined && roomType.price_per_person !== null) {
          roomTypeUpdate.price_per_person = roomType.price_per_person;
        }

        // Security: Auto-hide room if price is 0 or null
        // Determine the effective price value (new value or existing value from DB)
        const effectivePrice =
          roomTypeUpdate.price_per_person !== undefined
            ? roomTypeUpdate.price_per_person
            : roomTypeData?.price_per_person;

        // If price is <= 0 or null/undefined, force is_bookable = false
        if (effectivePrice === null || effectivePrice === undefined || effectivePrice <= 0) {
          // No valid price: force is_bookable = false
          roomTypeUpdate.is_bookable = false;
          console.log(
            `Auto-hiding room type ${roomType.id}: price is ${effectivePrice} (must be > 0 to be bookable)`,
          );
        } else {
          // Valid price (> 0): respect user's is_bookable value
          if (roomType.is_bookable !== undefined) {
            roomTypeUpdate.is_bookable = roomType.is_bookable;
          }
        }

        // Update description fields - always update if present in payload
        // This ensures that pre-filled values are saved even if they're empty strings
        if (roomType.description_1 !== undefined) {
          const desc1 =
            roomType.description_1 !== null && roomType.description_1 !== undefined
              ? String(roomType.description_1).trim()
              : null;
          roomTypeUpdate.description_1 = desc1 && desc1 !== '' ? desc1 : null;
        }
        if (roomType.description_2 !== undefined) {
          const desc2 =
            roomType.description_2 !== null && roomType.description_2 !== undefined
              ? String(roomType.description_2).trim()
              : null;
          roomTypeUpdate.description_2 = desc2 && desc2 !== '' ? desc2 : null;
        }
        if (roomType.description_3 !== undefined) {
          const desc3 =
            roomType.description_3 !== null && roomType.description_3 !== undefined
              ? String(roomType.description_3).trim()
              : null;
          roomTypeUpdate.description_3 = desc3 && desc3 !== '' ? desc3 : null;
        }

        console.log(`Description fields for ${roomType.id}:`, {
          description_1: roomTypeUpdate.description_1,
          description_2: roomTypeUpdate.description_2,
          description_3: roomTypeUpdate.description_3,
        });

        // MVP HACK: Set count to 9999 if it's lower than 1, or keep it at 9999
        // This prevents booking failures due to "no stock" without requiring manual stock management
        // Only update count if it's currently less than 1
        const currentCount = roomTypeData?.count || 0;
        if (currentCount < 1) {
          roomTypeUpdate.count = 9999;
        }

        // Debug logging
        console.log(
          `Updating room_type_count ${roomType.id}:`,
          JSON.stringify(roomTypeUpdate, null, 2),
        );
        console.log(`Current room_type_count data:`, JSON.stringify(roomTypeData, null, 2));

        // Update the room_type_count
        console.log(
          `Executing UPDATE for room_type_count ${roomType.id} with data:`,
          JSON.stringify(roomTypeUpdate, null, 2),
        );
        const { data: updatedRoomType, error: roomTypeError } = await supabase
          .from('room_type_counts')
          .update(roomTypeUpdate)
          .eq('id', roomType.id)
          .select()
          .single();

        if (roomTypeError) {
          console.error(`Error updating room_type_count ${roomType.id}:`, roomTypeError);
          // Continue with other room types even if one fails
          updatedRoomTypes.push({
            id: roomType.id,
            error: roomTypeError.message,
          });
        } else {
          console.log(
            `Successfully updated room_type_count ${roomType.id}:`,
            JSON.stringify(updatedRoomType, null, 2),
          );
          updatedRoomTypes.push(updatedRoomType);
        }
      }
    }

    // =====================================================
    // Step 9: Return saved settings and updated room types
    // =====================================================
    console.log(`Successfully processed ${updatedRoomTypes.length} room type updates`);
    console.log(`Updated room types:`, JSON.stringify(updatedRoomTypes, null, 2));

    return new Response(
      JSON.stringify({
        ok: true,
        data: {
          trip_booking_settings: savedSettings,
          room_types: updatedRoomTypes,
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    );
  } catch (error) {
    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return new Response(
        JSON.stringify({
          error: {
            message: 'Validation error',
            details: error.errors,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // Handle other errors
    console.error('Unexpected error in organizer-trip-booking-settings:', error);
    return new Response(
      JSON.stringify({
        error: {
          message: error.message || 'Internal server error',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    );
  }
});
