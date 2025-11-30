// Edge Function: Booking Public Config
// GET /api/booking/public/[org-slug]/[trip-slug]
// Returns public booking page configuration

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { mergeBookingSettings } from "../_shared/booking/config.utils.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "GET") {
    return new Response(
      JSON.stringify({ ok: false, error: "METHOD_NOT_ALLOWED" }),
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

    // Parse URL to get org-slug and trip-slug
    const url = new URL(req.url);
    const segments = url.pathname.split("/").filter((s) => s.length > 0);
    const orgSlug = segments[segments.length - 2];
    const tripSlug = segments[segments.length - 1];

    // Validate slugs
    if (!orgSlug || !tripSlug) {
      return new Response(
        JSON.stringify({ ok: false, error: "INVALID_SLUGS" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 400,
        },
      );
    }

    // 3.1 Get organisation by slug
    // Try slug column first (if exists), fallback to bedrijfsnaam
    let organisation: any = null;
    let orgError: any = null;

    // First try by slug column (if it exists in the schema)
    const { data: orgBySlug, error: slugError } = await supabase
      .from("organisaties")
      .select("id, bedrijfsnaam, stripe_account_id, application_fee_percentage")
      .eq("slug", orgSlug)
      .eq("status", "actief")
      .maybeSingle();

    if (orgBySlug && !slugError) {
      organisation = orgBySlug;
    } else {
      // Fallback: try bedrijfsnaam (case-insensitive, exact match preferred)
      const { data: orgByName, error: nameError } = await supabase
        .from("organisaties")
        .select("id, bedrijfsnaam, stripe_account_id, application_fee_percentage")
        .ilike("bedrijfsnaam", orgSlug)
        .eq("status", "actief")
        .maybeSingle();

      if (orgByName && !nameError) {
        organisation = orgByName;
      } else {
        orgError = nameError || slugError;
      }
    }

    if (orgError || !organisation) {
      console.error("Organisation not found:", orgError);
      return new Response(
        JSON.stringify({ ok: false, error: "ORGANISATION_NOT_FOUND" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // 3.1 Get trip by slug
    // Try slug column first (if exists), fallback to reiscode or reisnaam
    let trip: any = null;
    let tripError: any = null;

    // First try by slug column (if it exists in the schema)
    const { data: tripBySlug, error: slugError } = await supabase
      .from("trips")
      .select("id, reisnaam, reiscode, startdatum, einddatum, beschrijving")
      .eq("slug", tripSlug)
      .eq("organisatie_id", organisation.id)
      .maybeSingle();

    if (tripBySlug && !slugError) {
      trip = tripBySlug;
    } else {
      // Fallback: try reiscode (exact match)
      const { data: tripByCode, error: codeError } = await supabase
        .from("trips")
        .select("id, reisnaam, reiscode, startdatum, einddatum, beschrijving")
        .eq("reiscode", tripSlug)
        .eq("organisatie_id", organisation.id)
        .maybeSingle();

      if (tripByCode && !codeError) {
        trip = tripByCode;
      } else {
        // Last resort: try reisnaam (case-insensitive, partial match)
        const { data: tripByName, error: nameError } = await supabase
          .from("trips")
          .select("id, reisnaam, reiscode, startdatum, einddatum, beschrijving")
          .ilike("reisnaam", `%${tripSlug}%`)
          .eq("organisatie_id", organisation.id)
          .maybeSingle();

        if (tripByName && !nameError) {
          trip = tripByName;
        } else {
          tripError = nameError || codeError || slugError;
        }
      }
    }

    if (tripError || !trip) {
      console.error("Trip not found:", tripError);
      return new Response(
        JSON.stringify({ ok: false, error: "TRIP_NOT_FOUND" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // 3.2 Get organization_booking_settings (optional)
    const { data: orgSettings, error: orgSettingsError } = await supabase
      .from("organization_booking_settings")
      .select("*")
      .eq("organisatie_id", organisation.id)
      .maybeSingle();

    // 3.3 Get trip_booking_settings (optional)
    const { data: tripSettings, error: tripSettingsError } = await supabase
      .from("trip_booking_settings")
      .select("*")
      .eq("trip_id", trip.id)
      .maybeSingle();

    // Check if at least one settings exists
    if (!orgSettings && !tripSettings) {
      console.error("No booking settings found");
      return new Response(
        JSON.stringify({ ok: false, error: "SETTINGS_NOT_FOUND" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        },
      );
    }

    // Use empty objects if settings don't exist (for merging)
    const orgSettingsData = orgSettings || {};
    const tripSettingsData = tripSettings || {};

    // Merge settings
    const mergedSettings = mergeBookingSettings(orgSettingsData, tripSettingsData);

    // Check enable_booking_url flag (return 404 if false)
    if (!mergedSettings.flags.enableBookingUrl) {
      return new Response(
        JSON.stringify({ ok: false, error: "BOOKING_URL_NOT_ENABLED" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 404,
        },
      );
    }

    // 3.4 Get bookable room types
    // First get accommodations for this trip
    const { data: accommodations, error: accommodationsError } = await supabase
      .from("trip_accommodations")
      .select("id, city, hotel_name, check_in_date, check_out_date")
      .eq("trip_id", trip.id);

    if (accommodationsError) {
      console.error("Error fetching accommodations:", accommodationsError);
    }

    // Get room types for all accommodations of this trip
    const accommodationIds = (accommodations || []).map((acc) => acc.id);
    let roomTypes: any[] = [];

    if (accommodationIds.length > 0) {
      const { data: roomTypesData, error: roomTypesError } = await supabase
        .from("room_type_counts")
        .select("id, room_type, price_per_person, is_bookable, price_label, count")
        .in("accommodation_id", accommodationIds)
        .eq("is_bookable", true)
        .order("id", { ascending: true });

      if (roomTypesError) {
        console.error("Error fetching room types:", roomTypesError);
      } else {
        roomTypes = roomTypesData || [];
      }
    }

    // Get occupancy from room_availability.max_occupancy (source of truth)
    // This ensures consistency with automatic room assignment and existing room logic
    const occupancyMap = new Map<string, number>();
    if (accommodationIds.length > 0) {
      const { data: availability, error: availabilityError } = await supabase
        .from("room_availability")
        .select("room_type, max_occupancy")
        .in("accommodation_id", accommodationIds)
        .eq("is_available", true);

      if (availabilityError) {
        console.error("Error fetching room availability:", availabilityError);
      } else if (availability) {
        // Build map: room_type -> max_occupancy
        // Use first occurrence of each room_type (all rooms of same type should have same max_occupancy)
        for (const item of availability) {
          if (item.room_type && !occupancyMap.has(item.room_type)) {
            occupancyMap.set(item.room_type, item.max_occupancy);
          }
        }
      }
    }

    // Transform room types to required format
    // Use occupancy from room_availability.max_occupancy (not from string parsing)
    const roomtypes = roomTypes.map((rt) => {
      const roomType = rt.room_type || "Unknown";
      const occupancy = occupancyMap.get(roomType) ?? null;

      // Safety check: warn if occupancy not found
      if (!occupancyMap.has(roomType)) {
        console.warn(`Missing occupancy for room_type: ${roomType}`);
      }

      return {
        room_type_count_id: rt.id,
        room_type_label: roomType,
        occupancy,
        quantity: rt.count || 0, // Available quantity from count column
        unit_price_per_person: rt.price_per_person || 0,
        price_label: rt.price_label || null,
        is_bookable: rt.is_bookable ?? true,
      };
    });

    // 3.5 Extras come from merged settings
    const extras = mergedSettings.extrasConfig || [];

    // 3.6 Get flights, transport, and activities for timeline
    // Execute queries in parallel for efficiency
    const [flightsResult, transportResult, activitiesResult] = await Promise.all([
      // Get flights for this trip
      supabase
        .from("trip_flights")
        .select("*")
        .eq("trip_id", trip.id)
        .order("departure_time", { ascending: true }),
      
      // Get transport for this trip
      supabase
        .from("trip_transport")
        .select("*")
        .eq("trip_id", trip.id)
        .order("transport_date", { ascending: true }),
      
      // Get activities for this trip
      supabase
        .from("activiteiten")
        .select("*")
        .eq("reis_id", trip.id)
        .order("datum", { ascending: true }),
    ]);

    // Extract data from results (handle errors gracefully)
    const flights = flightsResult.data || [];
    const transport = transportResult.data || [];
    const activities = activitiesResult.data || [];

    // Log errors if any (but don't fail the request)
    if (flightsResult.error) {
      console.error("Error fetching flights:", flightsResult.error);
    }
    if (transportResult.error) {
      console.error("Error fetching transport:", transportResult.error);
    }
    if (activitiesResult.error) {
      console.error("Error fetching activities:", activitiesResult.error);
    }

    // Build response
    const response = {
      ok: true,
      organisation: {
        id: organisation.id,
        name: organisation.bedrijfsnaam,
        slug: orgSlug,
        branding: mergedSettings.branding,
      },
      trip: {
        id: trip.id,
        slug: tripSlug,
        title: trip.reisnaam,
        startDate: trip.startdatum,
        endDate: trip.einddatum,
        isBookable: mergedSettings.flags.tripIsBookable,
        enableBookingUrl: mergedSettings.flags.enableBookingUrl,
        isSoldOut: mergedSettings.flags.isSoldOut,
      },
      roomtypes,
      extras,
      settings: mergedSettings,
      flights,
      transport,
      activities,
      accommodations: accommodations || [],
    };

    return new Response(JSON.stringify(response), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    console.error("Unexpected error:", error);
    return new Response(
      JSON.stringify({ ok: false, error: "INTERNAL_SERVER_ERROR", message: error.message }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 500,
      },
    );
  }
});

