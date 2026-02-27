// Edge Function: Organizer Booking Settings
// POST /api/organizer/settings/booking
// Create/update organization booking settings

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

import { OrganizationBookingSettingsInputSchema } from '../_shared/booking/booking.schemas.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST' && req.method !== 'GET') {
    return new Response(JSON.stringify({ error: { message: 'Method not allowed' } }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 405,
    });
  }

  // Handle GET request (fetch settings)
  if (req.method === 'GET') {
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
      // Step 3: Fetch organization booking settings
      // =====================================================
      const { data: settings, error: fetchError } = await supabase
        .from('organization_booking_settings')
        .select('*')
        .eq('organisatie_id', dbUser.organisatie_id)
        .maybeSingle();

      if (fetchError) {
        console.error('Error fetching organization booking settings:', fetchError);
        return new Response(
          JSON.stringify({
            error: {
              message: 'Failed to fetch organization booking settings',
              details: fetchError.message,
            },
          }),
          {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            status: 500,
          },
        );
      }

      // Return settings (or empty object if not found)
      return new Response(
        JSON.stringify({
          ok: true,
          data: settings || {},
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      );
    } catch (error) {
      console.error('Unexpected error in organizer-settings-booking (GET):', error);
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

    // Verify user with access token (service_role can also verify tokens)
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
    // Step 3: Parse and validate input
    // =====================================================
    const body = await req.json();
    console.log(
      'Received body.default_room_config:',
      JSON.stringify(body.default_room_config, null, 2),
    );
    const validated = OrganizationBookingSettingsInputSchema.parse(body);
    console.log(
      'Validated default_room_config:',
      JSON.stringify(validated.default_room_config, null, 2),
    );

    // =====================================================
    // Step 4: Prepare data for UPSERT
    // =====================================================
    // Build update object with only provided fields
    const updateData: any = {
      organisatie_id: dbUser.organisatie_id,
      updated_at: new Date().toISOString(),
    };

    // Add only fields that are provided (not undefined)
    if (validated.branding_logo_url !== undefined) {
      updateData.branding_logo_url = validated.branding_logo_url;
    }
    if (validated.branding_header_image_url !== undefined) {
      updateData.branding_header_image_url = validated.branding_header_image_url;
    }
    if (validated.branding_primary_color !== undefined) {
      updateData.branding_primary_color = validated.branding_primary_color;
    }
    if (validated.branding_secondary_color !== undefined) {
      updateData.branding_secondary_color = validated.branding_secondary_color;
    }
    if (validated.branding_background_color !== undefined) {
      updateData.branding_background_color = validated.branding_background_color;
    }
    if (validated.branding_header_background_color !== undefined) {
      updateData.branding_header_background_color = validated.branding_header_background_color;
    }
    if (validated.branding_button_color !== undefined) {
      updateData.branding_button_color = validated.branding_button_color;
    }
    if (validated.welcome_text !== undefined) {
      updateData.welcome_text = validated.welcome_text;
    }
    if (validated.persons_config !== undefined) {
      updateData.persons_config = validated.persons_config;
    }
    if (validated.roomtypes_config !== undefined) {
      updateData.roomtypes_config = validated.roomtypes_config;
    }
    if (validated.extras_config !== undefined) {
      updateData.extras_config = validated.extras_config;
    }
    if (validated.deposit_enabled_default !== undefined) {
      updateData.deposit_enabled_default = validated.deposit_enabled_default;
    }
    if (validated.deposit_percentage_default !== undefined) {
      updateData.deposit_percentage_default = validated.deposit_percentage_default;
    }
    if (validated.payment_providers_default !== undefined) {
      updateData.payment_providers_default = validated.payment_providers_default;
    }
    if (validated.modal_config !== undefined) {
      updateData.modal_config = validated.modal_config;
    }
    if (validated.longinfo_default !== undefined) {
      updateData.longinfo_default = validated.longinfo_default;
    }
    if (validated.faq_default !== undefined) {
      updateData.faq_default = validated.faq_default;
    }
    if (validated.default_room_config !== undefined) {
      console.log(
        'Setting updateData.default_room_config with image_urls:',
        JSON.stringify(
          validated.default_room_config.map((r: any) => ({ name: r.name, image_url: r.image_url })),
          null,
          2,
        ),
      );
      updateData.default_room_config = validated.default_room_config;
    }

    // =====================================================
    // Step 5: UPSERT organization_booking_settings
    // =====================================================
    // Use upsert with conflict resolution on organisatie_id
    console.log(
      'About to upsert with updateData.default_room_config:',
      JSON.stringify(
        updateData.default_room_config?.map((r: any) => ({ name: r.name, image_url: r.image_url })),
        null,
        2,
      ),
    );
    const { data: savedSettings, error: upsertError } = await supabase
      .from('organization_booking_settings')
      .upsert(updateData, {
        onConflict: 'organisatie_id',
        ignoreDuplicates: false,
      })
      .select()
      .single();

    if (savedSettings) {
      console.log(
        'Saved default_room_config:',
        JSON.stringify(
          savedSettings.default_room_config?.map((r: any) => ({
            name: r.name,
            image_url: r.image_url,
          })),
          null,
          2,
        ),
      );
    }

    if (upsertError) {
      console.error('Error upserting organization booking settings:', upsertError);
      return new Response(
        JSON.stringify({
          error: {
            message: 'Failed to save organization booking settings',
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
    // Step 6: Return saved settings
    // =====================================================
    return new Response(
      JSON.stringify({
        ok: true,
        data: savedSettings,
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
    console.error('Unexpected error in organizer-settings-booking:', error);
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
