// Edge Function: Booking Complete
// POST /api/booking/[booking_id]/complete
// After-booking flow: complete pilgrim data

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { BookingCompleteInputSchema } from "../_shared/booking/booking.schemas.ts";
import { normalizeGender } from "../_shared/booking/gender.utils.ts";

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
    const validated = BookingCompleteInputSchema.parse(body);

    // Validate and consume token atomically via RPC
    const { data: tokenRow, error: tokenError } = await supabase.rpc(
      "rpc_consume_booking_completion_token",
      { p_token: validated.token }
    );

    if (tokenError || !tokenRow || tokenRow.length === 0) {
      console.error("Error consuming completion token:", tokenError);
      
      // Map database errors to appropriate HTTP status codes
      const errorMessage = tokenError?.message || "Unknown error";
      let statusCode = 400;
      
      if (errorMessage.includes("TOKEN_NOT_FOUND")) {
        statusCode = 404;
      } else if (errorMessage.includes("TOKEN_EXPIRED") || errorMessage.includes("TOKEN_ALREADY_USED")) {
        statusCode = 410; // Gone
      } else if (errorMessage.includes("TOKEN_REQUIRED")) {
        statusCode = 400;
      }

      return new Response(
        JSON.stringify({
          error: {
            message: errorMessage.includes("TOKEN_NOT_FOUND") 
              ? "Invalid token"
              : errorMessage.includes("TOKEN_EXPIRED")
              ? "Token has expired"
              : errorMessage.includes("TOKEN_ALREADY_USED")
              ? "Token has already been used"
              : "Invalid or expired token"
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: statusCode,
        },
      );
    }

    // Use tokenRow as single source of truth for booking_id
    const bookingId = tokenRow[0].booking_id;

    // Get booking to retrieve version for optimistic locking
    const { data: bookingData, error: bookingError } = await supabase
      .from("bookings")
      .select("id, booking_number, version")
      .eq("id", bookingId)
      .single();

    if (bookingError || !bookingData) {
      return new Response(
        JSON.stringify({ error: { message: "Booking not found" } }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // Validate that all pilgrims have required fields and normalize gender
    const normalizedPilgrims = validated.pilgrims.map((pilgrim, index) => {
      // Normalize gender before sending to RPC
      const normalizedGender = normalizeGender(pilgrim.gender);
      
      // Validate required fields
      if (!pilgrim.first_name || !pilgrim.last_name) {
        throw new Error(`Pilgrim ${index + 1}: first_name and last_name are required`);
      }

      return {
        ...pilgrim,
        gender: normalizedGender, // Normalized to 'man' or 'vrouw'
      };
    });

    // Call RPC function to complete booking with all pilgrims in a single transaction
    // Note: Token validation and consumption already happened above via rpc_consume_booking_completion_token
    // The RPC rpc_complete_booking_with_pilgrims will still validate the token internally for safety
    const { data: completeResult, error: rpcError } = await supabase.rpc(
      "rpc_complete_booking_with_pilgrims",
      {
        p_token: validated.token,
        p_pilgrims_data: normalizedPilgrims,
        p_expected_version: bookingData.version || null, // Optional version check
      }
    );

    if (rpcError || !completeResult || completeResult.length === 0) {
      console.error("Error completing booking via RPC:", rpcError);
      
      // Handle specific error cases
      if (rpcError?.message?.includes("Token")) {
        return new Response(
          JSON.stringify({
            error: { message: rpcError.message },
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 401,
          },
        );
      }
      
      if (rpcError?.message?.includes("Version mismatch")) {
        return new Response(
          JSON.stringify({
            error: { message: "Booking was modified concurrently. Please refresh and try again." },
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 409,
          },
        );
      }
      
      // Handle booking pilgrim count mismatch
      if (rpcError?.message?.includes("BOOKING_PILGRIM_COUNT_MISMATCH")) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: "BOOKING_PILGRIM_COUNT_MISMATCH",
            error: {
              message: "Number of provided pilgrims does not match the booking. Please provide data for all pilgrims.",
            },
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          },
        );
      }
      
      // Handle room type booked mismatch
      if (rpcError?.message?.includes("ROOM_TYPE_BOOKED_MISMATCH")) {
        return new Response(
          JSON.stringify({
            ok: false,
            code: "ROOM_TYPE_BOOKED_MISMATCH",
            error: {
              message: "Room type mismatch detected. Please contact support.",
            },
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          },
        );
      }

      return new Response(
        JSON.stringify({
          error: {
            message: `Failed to complete booking: ${rpcError?.message || "Unknown error"}`,
          },
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    const result = completeResult[0];

    // TODO: (Optional) Trigger automatic group/room assignment
    // This will be handled by existing automatic assignment logic when triggered manually

    return new Response(
      JSON.stringify({
        ok: true,
        message: "Booking completed successfully",
        booking_id: result.booking_id,
        booking_number: result.booking_number,
        pilgrims_processed: result.pilgrims_processed,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (error) {
    return new Response(
      JSON.stringify({ error: { message: error.message } }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      },
    );
  }
});

