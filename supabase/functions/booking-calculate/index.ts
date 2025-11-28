// Edge Function: Booking Price Calculation
// POST /api/booking/calculate
// Server-side price calculation with full validation

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { BookingCalculateInputSchema } from "../_shared/booking/booking.schemas.ts";
import {
  getOrganizationBookingSettings,
  getTripBookingSettings,
  getRoomTypeCountsByIds,
  getExtrasConfig,
  getTripWithValidation,
} from "../_shared/db/booking.queries.ts";
import { mergeBookingSettings } from "../_shared/booking/config.utils.ts";
import {
  validateRoomSelection,
  validateExtrasSelection,
  calculatePrice,
  calculateTotalPilgrims,
  type RoomSelectionItemWithPrice,
  type RoomTypeCountData,
  type ExtrasConfigData,
} from "../_shared/booking/price.utils.ts";
import type { PriceCalculationResponse, PriceCalculationBreakdownRoom, PriceCalculationBreakdownExtra } from "../_shared/booking/booking.types.ts";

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
    const validated = BookingCalculateInputSchema.parse(body);

    // =====================================================
    // Step 1: Validate trip and organisation belong together
    // =====================================================
    const trip = await getTripWithValidation(
      supabase,
      validated.trip_id,
      validated.organisation_id,
    );

    // =====================================================
    // Step 2: Get booking settings (org + trip)
    // =====================================================
    const orgSettings = await getOrganizationBookingSettings(
      supabase,
      validated.organisation_id,
    );

    if (!orgSettings) {
      return new Response(
        JSON.stringify({
          error: { message: "Organization booking settings not found" },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    const tripSettings = await getTripBookingSettings(supabase, validated.trip_id);

    // Merge settings
    const mergedSettings = mergeBookingSettings(orgSettings, tripSettings || {});

    // =====================================================
    // Step 3: Validate booking is allowed
    // =====================================================
    // A. Check if booking is enabled
    if (!mergedSettings.flags.enableBookingUrl) {
      return new Response(
        JSON.stringify({
          error: { message: "Booking is not enabled for this trip" },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 403,
        },
      );
    }

    // B. Check if trip is bookable
    if (!mergedSettings.flags.tripIsBookable) {
      return new Response(
        JSON.stringify({
          error: { message: "This trip is not currently bookable" },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 403,
        },
      );
    }

    // C. Check if trip is sold out
    if (mergedSettings.flags.isSoldOut) {
      return new Response(
        JSON.stringify({
          error: { message: "This trip is sold out" },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 403,
        },
      );
    }

    // =====================================================
    // Step 4: Get room type counts for validation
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
    // Step 5: Validate room selection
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
            message: "Room selection validation failed",
            details: roomValidationErrors,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 6: Get extras config and validate extras selection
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
              message: "Extras selection validation failed",
              details: extrasValidationErrors,
            },
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          },
        );
      }
    }

    // =====================================================
    // Step 7: Prepare room selection with prices
    // =====================================================
    const roomSelectionWithPrice: RoomSelectionItemWithPrice[] = validated.room_selection.map(
      (room) => {
        const roomTypeCount = roomTypeCountsMap.get(room.room_type_count_id);
        if (!roomTypeCount) {
          throw new Error(`Room type count not found: ${room.room_type_count_id}`);
        }

        return {
          room_type_count_id: room.room_type_count_id,
          room_type_label: room.room_type_label,
          quantity: room.quantity,
          occupancy: room.occupancy, // Metadata only, not used in calculation
          unit_price_per_person: roomTypeCount.price_per_person || 0,
        };
      },
    );

    // =====================================================
    // Step 8: Calculate prices
    // =====================================================
    const priceResult = calculatePrice({
      roomSelection: roomSelectionWithPrice,
      extrasSelection: validated.extras_selection,
      depositEnabled: mergedSettings.depositEnabled,
      depositPercentage: mergedSettings.depositPercentage,
    });

    // =====================================================
    // Step 9: Build breakdown for response
    // =====================================================
    const breakdownRooms: PriceCalculationBreakdownRoom[] = roomSelectionWithPrice.map(
      (room) => ({
        room_type_count_id: room.room_type_count_id,
        room_type_label: room.room_type_label,
        quantity: room.quantity,
        unit_price_per_person: room.unit_price_per_person,
        total_price: room.quantity * room.unit_price_per_person,
      }),
    );

    const breakdownExtras: PriceCalculationBreakdownExtra[] =
      validated.extras_selection?.map((extra) => {
        let totalPrice = 0;
        if (extra.price_type === "per_person") {
          totalPrice = extra.unit_price * extra.quantity;
        } else {
          totalPrice = extra.unit_price;
        }

        return {
          extra_code: extra.extra_code,
          name: extra.name,
          quantity: extra.quantity,
          unit_price: extra.unit_price,
          price_type: extra.price_type,
          total_price: totalPrice,
        };
      }) || [];

    // =====================================================
    // Step 10: Calculate total pilgrims count
    // =====================================================
    const totalPilgrims = calculateTotalPilgrims(validated.room_selection);

    // Validate that total pilgrims matches provided count
    if (totalPilgrims !== validated.pilgrims_count) {
      return new Response(
        JSON.stringify({
          error: {
            message: `Pilgrims count mismatch: calculated ${totalPilgrims}, provided ${validated.pilgrims_count}`,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // =====================================================
    // Step 11: Build and return response
    // =====================================================
    const response: PriceCalculationResponse = {
      ok: true,
      roomsAmount: priceResult.roomsAmount,
      extrasAmount: priceResult.extrasAmount,
      totalAmount: priceResult.totalAmount,
      depositAmount: priceResult.depositAmount,
      currency: "EUR",
      breakdown: {
        rooms: breakdownRooms,
        extras: breakdownExtras,
      },
      metadata: {
        pilgrimsCount: totalPilgrims,
        timestamp: new Date().toISOString(),
      },
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    // Handle Zod validation errors
    if (error.name === "ZodError") {
      return new Response(
        JSON.stringify({
          error: {
            message: "Validation failed",
            details: error.errors,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // Handle other errors
    console.error("Error in booking-calculate:", error);
    return new Response(
      JSON.stringify({
        error: {
          message: error.message || "Internal server error",
        },
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});
