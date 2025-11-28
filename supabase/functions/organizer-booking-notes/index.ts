// Edge Function: Organizer Booking Notes
// POST /api/organizer/bookings/[id]/notes
// Add note to a booking

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { z } from "https://deno.land/x/zod@v3.22.4/mod.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const BookingNoteInputSchema = z.object({
  note_text: z.string().min(1),
});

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

    // Get auth token from headers
    const authHeader = req.headers.get("Authorization");
    // TODO: Validate authentication
    // TODO: Get user's organisation_id and user_id
    // TODO: Parse booking_id from URL path
    // TODO: Validate booking belongs to user's organisation
    // TODO: Parse and validate input
    const body = await req.json();
    const validated = BookingNoteInputSchema.parse(body);
    // TODO: Create booking_notes entry
    // TODO: Return created note

    return new Response(
      JSON.stringify({ ok: true, message: "Not implemented yet" }),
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

