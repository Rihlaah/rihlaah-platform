// Edge Function: Create Booking
// POST /api/booking/create
// Creates a booking with full price calculation

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import { BookingCreateInputSchema } from '../_shared/booking/booking.schemas.ts';
import { mergeBookingSettings } from '../_shared/booking/config.utils.ts';
import { normalizeGender } from '../_shared/booking/gender.utils.ts';
import {
  calculatePrice,
  calculateTotalPilgrims,
  type ExtrasConfigData,
  type RoomSelectionItemWithPrice,
  type RoomTypeCountData,
  validateExtrasSelection,
  validateRoomSelection,
} from '../_shared/booking/price.utils.ts';
import {
  getExtrasConfig,
  getOrganizationBookingSettings,
  getRoomTypeCountsByIds,
  getTripBookingSettings,
  getTripWithValidation,
} from '../_shared/db/booking.queries.ts';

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
    // Initialize Supabase client
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    );

    // =====================================================
    // Step 1: Parse and validate input
    // =====================================================
    const body = await req.json();
    const validated = BookingCreateInputSchema.parse(body);

    // Normalize gender for main booker
    const normalizedGender = normalizeGender(validated.main_booker.gender);

    // =====================================================
    // Step 2: Validate trip and organisation belong together
    // =====================================================
    const tripData = await getTripWithValidation(
      supabase,
      validated.trip_id,
      validated.organisation_id,
    );

    // =====================================================
    // Step 3: Get booking settings (org + trip)
    // =====================================================
    const orgSettings = await getOrganizationBookingSettings(supabase, validated.organisation_id);

    if (!orgSettings) {
      return new Response(
        JSON.stringify({
          error: { message: 'Organization booking settings not found' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 404,
        },
      );
    }

    const tripSettings = await getTripBookingSettings(supabase, validated.trip_id);

    // Merge settings
    const mergedSettings = mergeBookingSettings(orgSettings, tripSettings || {});

    // =====================================================
    // Step 4: Validate booking is allowed (flags check)
    // =====================================================
    // A. Check if booking is enabled
    if (!mergedSettings.flags.enableBookingUrl) {
      return new Response(
        JSON.stringify({
          error: { message: 'Booking is not enabled for this trip' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // B. Check if trip is bookable
    if (!mergedSettings.flags.tripIsBookable) {
      return new Response(
        JSON.stringify({
          error: { message: 'This trip is not currently bookable' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // C. Check if trip is sold out
    if (mergedSettings.flags.isSoldOut) {
      return new Response(
        JSON.stringify({
          error: { message: 'This trip is sold out' },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 5: Validate room_selection quantities
    // =====================================================
    const totalPilgrimsFromRooms = calculateTotalPilgrims(validated.room_selection);

    if (totalPilgrimsFromRooms !== validated.pilgrims_count) {
      return new Response(
        JSON.stringify({
          error: {
            message: `Pilgrims count mismatch: room_selection quantities sum to ${totalPilgrimsFromRooms}, but pilgrims_count is ${validated.pilgrims_count}`,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    if (totalPilgrimsFromRooms < 1) {
      return new Response(
        JSON.stringify({
          error: {
            message:
              'At least one pilgrim is required (room_selection quantities must sum to >= 1)',
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 6: Get room type counts for validation and pricing
    // =====================================================
    const roomTypeCountIds = validated.room_selection.map((r) => r.room_type_count_id);
    const roomTypeCountsData = await getRoomTypeCountsByIds(supabase, roomTypeCountIds);

    // Build map for quick lookup
    const roomTypeCountsMap = new Map<string, RoomTypeCountData>();
    for (const rtc of roomTypeCountsData) {
      roomTypeCountsMap.set(rtc.id, {
        id: rtc.id,
        room_type: rtc.room_type,
        price_per_person: rtc.price_per_person,
        is_bookable: rtc.is_bookable,
        count: rtc.count,
        price_label: rtc.price_label,
      });
    }

    // =====================================================
    // Step 7: Validate room selection
    // =====================================================
    const roomValidationResults = validateRoomSelection(
      validated.room_selection,
      roomTypeCountsMap,
    );

    const roomValidationErrors = roomValidationResults
      .filter((r) => !r.isValid)
      .flatMap((r) => r.errors);

    if (roomValidationErrors.length > 0) {
      return new Response(
        JSON.stringify({
          error: {
            message: 'Room selection validation failed',
            details: roomValidationErrors,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 8: Get extras config and validate extras selection
    // =====================================================
    const extrasConfigData = await getExtrasConfig(
      supabase,
      validated.organisation_id,
      validated.trip_id,
    );

    // Build map for quick lookup
    const extrasConfigMap = new Map<string, ExtrasConfigData>();
    for (const extra of extrasConfigData) {
      extrasConfigMap.set(extra.code, {
        code: extra.code,
        name: extra.name,
        description: extra.description,
        price_type: extra.price_type,
        unit_price: extra.unit_price,
        max_quantity: extra.max_quantity,
        is_default_selected: extra.is_default_selected,
        is_active: extra.is_active,
      });
    }

    // Validate extras selection if provided
    if (validated.extras_selection && validated.extras_selection.length > 0) {
      const extrasValidationResults = validateExtrasSelection(
        validated.extras_selection,
        extrasConfigMap,
      );

      const extrasValidationErrors = extrasValidationResults
        .filter((r) => !r.isValid)
        .flatMap((r) => r.errors);

      if (extrasValidationErrors.length > 0) {
        return new Response(
          JSON.stringify({
            error: {
              message: 'Extras selection validation failed',
              details: extrasValidationErrors,
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400,
          },
        );
      }
    }

    // =====================================================
    // Step 9: Prepare room selection with prices (snapshot)
    // =====================================================
    const roomSelectionWithPrice: RoomSelectionItemWithPrice[] = validated.room_selection.map(
      (room) => {
        const roomTypeCount = roomTypeCountsMap.get(room.room_type_count_id);
        if (!roomTypeCount) {
          throw new Error(`Room type count not found: ${room.room_type_count_id}`);
        }

        return {
          room_type_count_id: room.room_type_count_id,
          room_type: roomTypeCount.room_type, // Snapshot from database
          room_type_label: room.room_type_label,
          quantity: room.quantity,
          occupancy: room.occupancy, // Metadata only, not used in calculation
          unit_price_per_person: roomTypeCount.price_per_person || 0, // Snapshot from database
        };
      },
    );

    // =====================================================
    // Step 9.5: Prepare extras selection with prices (snapshot)
    // CRITICAL: We must enrich extras with price snapshots from database
    // =====================================================
    const extrasSelectionWithPrice =
      validated.extras_selection && validated.extras_selection.length > 0
        ? validated.extras_selection.map((extra) => {
            const extraConfig = extrasConfigMap.get(extra.extra_code);
            if (!extraConfig) {
              // Should be validated already, but fallback to original if config missing
              console.warn(
                `[booking-create] Extra config not found for ${extra.extra_code}, using original data`,
              );
              return extra;
            }

            // Get snapshot values from database config
            const unitPrice = extraConfig.unit_price;
            const priceType = extraConfig.price_type;

            // Calculate total_price based on price_type
            const totalPrice = priceType === 'per_person' ? unitPrice * extra.quantity : unitPrice;

            // Round to 2 decimal places
            const roundedTotalPrice = Math.round(totalPrice * 100) / 100;

            // Return enriched object with price snapshots
            return {
              extra_code: extra.extra_code,
              name: extraConfig.name, // Use name from config (snapshot)
              unit_price: unitPrice, // Snapshot from database
              price_type: priceType, // Snapshot from database
              quantity: extra.quantity,
              total_price: roundedTotalPrice, // Calculated snapshot
            };
          })
        : null;

    // =====================================================
    // Step 10: Calculate prices using price calculation engine
    // Use enriched data with price snapshots
    // =====================================================
    const priceResult = calculatePrice({
      roomSelection: roomSelectionWithPrice,
      extrasSelection: extrasSelectionWithPrice || undefined,
      depositEnabled: mergedSettings.depositEnabled,
      depositPercentage: mergedSettings.depositPercentage,
    });

    // =====================================================
    // Step 11: Prepare calculated amounts for RPC
    // =====================================================
    const calculatedAmounts = {
      total_amount: priceResult.totalAmount,
      rooms_amount: priceResult.roomsAmount,
      extras_amount: priceResult.extrasAmount,
    };

    // =====================================================
    // Step 11.5: Add deposit_amount to calculated amounts
    // Alleen deposit_amount opslaan als de gebruiker voor aanbetaling kiest
    // =====================================================
    const calculatedAmountsWithDeposit = {
      ...calculatedAmounts,
      deposit_amount: validated.payment_method === 'deposit' ? priceResult.depositAmount : null,
    };

    // =====================================================
    // Step 12: Call RPC function to create booking with pilgrims in a single transaction
    // CRITICAL: We use enriched data with price snapshots (roomSelectionWithPrice, extrasSelectionWithPrice)
    // =====================================================

    // DEBUGGING: Log de data die we naar de DB gaan sturen
    console.log('[booking-create] --- PAYLOAD CHECK ---');
    console.log(
      '[booking-create] Room Selection (Enriched):',
      JSON.stringify(roomSelectionWithPrice?.[0] || 'Empty'),
    );
    console.log(
      '[booking-create] Extras Selection (Enriched):',
      JSON.stringify(extrasSelectionWithPrice?.[0] || 'Empty'),
    );

    // Check of we per ongeluk de validated versie gebruiken
    if (JSON.stringify(roomSelectionWithPrice) === JSON.stringify(validated.room_selection)) {
      console.error(
        '[booking-create] WAARSCHUWING: Enriched data is identiek aan input! Dit klopt niet.',
      );
    }

    const { data: bookingResult, error: rpcError } = await supabase.rpc(
      'rpc_create_booking_with_pilgrims',
      {
        p_organisation_id: validated.organisation_id,
        p_trip_id: validated.trip_id,
        p_trip_reiscode: tripData.reiscode,
        p_main_booker: {
          first_name: validated.main_booker.first_name,
          last_name: validated.main_booker.last_name,
          birthdate: validated.main_booker.birthdate || null,
          gender: validated.main_booker.gender, // Original input (snapshot)
          email: validated.main_booker.email,
          phone: validated.main_booker.phone || null,
        },
        p_room_selection: roomSelectionWithPrice, // CRITICAL: Use enriched data with unit_price_per_person
        p_extras_selection: extrasSelectionWithPrice || null, // CRITICAL: Use enriched data with unit_price, price_type, total_price
        p_pilgrims_count: validated.pilgrims_count,
        p_payment_method: validated.payment_method,
        p_payment_provider: validated.payment_provider || null, // NIEUW: Payment provider (ideal, bancontact, creditcard, cash, etc.)
        p_calculated_amounts: calculatedAmountsWithDeposit,
      },
    );

    if (rpcError || !bookingResult || bookingResult.length === 0) {
      console.error('Error creating booking via RPC:', rpcError);

      // Handle specific error codes from RPC
      const errorMessage = rpcError?.message || 'Unknown error';

      // Room capacity exceeded
      if (errorMessage.includes('ROOM_CAPACITY_EXCEEDED')) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'ROOM_CAPACITY_EXCEEDED',
            error: {
              message:
                'The requested room type is no longer available. Please select different rooms.',
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 409, // Conflict
          },
        );
      }

      // Room type not found or not bookable
      if (
        errorMessage.includes('ROOM_TYPE_NOT_FOUND') ||
        errorMessage.includes('ROOM_TYPE_NOT_BOOKABLE')
      ) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'ROOM_TYPE_INVALID',
            error: {
              message: 'One or more selected room types are invalid or no longer bookable.',
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400,
          },
        );
      }

      // Pilgrims count mismatch
      if (errorMessage.includes('PILGRIMS_COUNT_MISMATCH')) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: 'PILGRIMS_COUNT_MISMATCH',
            error: {
              message: 'Pilgrims count does not match room selection quantities.',
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 400,
          },
        );
      }

      // Generic error
      return new Response(
        JSON.stringify({
          error: {
            message: `Failed to create booking: ${errorMessage}`,
          },
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      );
    }

    const bookingData = bookingResult[0];

    // =====================================================
    // Step 13: Return response with all booking details including amounts
    // Use amounts from RPC return (stored in database) as source of truth
    // =====================================================
    return new Response(
      JSON.stringify({
        ok: true,
        booking: {
          id: bookingData.booking_id,
          booking_number: bookingData.booking_number,
          status: bookingData.booking_status,
          payment_status: bookingData.payment_status,
          created_at: bookingData.created_at,
          rooms_amount: bookingData.rooms_amount || priceResult.roomsAmount, // Fallback to calculated if RPC doesn't return it
          extras_amount: bookingData.extras_amount || priceResult.extrasAmount,
          total_amount: bookingData.total_amount || priceResult.totalAmount,
          deposit_amount: bookingData.deposit_amount || priceResult.depositAmount,
          currency: 'EUR',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 201,
      },
    );
  } catch (error) {
    // Handle Zod validation errors
    if (error.name === 'ZodError') {
      return new Response(
        JSON.stringify({
          error: {
            message: 'Validation failed',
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
    return new Response(
      JSON.stringify({
        error: {
          message: error.message || 'Internal server error',
        },
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      },
    );
  }
});
