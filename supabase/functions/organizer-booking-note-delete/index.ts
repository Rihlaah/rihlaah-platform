// Edge Function: Organizer Booking Note Delete
// DELETE /api/organizer/bookings/[id]/notes/[note_id]
// Delete a booking note

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "DELETE") {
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
    // TODO: Get user's organisation_id
    // TODO: Parse booking_id and note_id from URL path
    // TODO: Validate booking belongs to user's organisation
    // TODO: Delete booking_notes entry (RLS ensures organisation match)
    // TODO: Return success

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

