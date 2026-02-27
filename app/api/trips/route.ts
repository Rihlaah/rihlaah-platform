import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

// Create admin client
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export async function POST(req: NextRequest) {
  try {
    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[api/trips] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[api/trips] Access token received, length:', accessToken.length);

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    console.log('[api/trips] User check:', { user: user?.id, error: authError?.message });

    if (authError || !user) {
      console.log('[api/trips] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Check if user is organisator (or admin) using admin client
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    console.log('[api/trips] DB user check:', { dbUser, dbError });

    if (dbError || !dbUser) {
      return NextResponse.json(
        { error: 'Unauthorized - User not found in database' },
        { status: 401 },
      );
    }

    // Only organisators and admins can create trips
    const { hasAnyRole } = await import('@/lib/roleUtils');
    if (!hasAnyRole(dbUser.role, ['organisator', 'admin'])) {
      return NextResponse.json(
        { error: 'Unauthorized - Organisator or admin access required' },
        { status: 403 },
      );
    }

    // Parse request body
    const body = await req.json();
    const { organisatieId, formData } = body;

    console.log('[api/trips] Creating trip:', { organisatieId, formData });

    // Verify organisatie_id matches user's organisation (unless admin)
    const { hasRole } = await import('@/lib/roleUtils');
    if (hasRole(dbUser.role, 'organisator') && dbUser.organisatie_id !== organisatieId) {
      return NextResponse.json(
        { error: 'Forbidden - Cannot create trips for other organisations' },
        { status: 403 },
      );
    }

    if (!organisatieId || !formData) {
      return NextResponse.json(
        { error: 'Bad Request - organisatieId and formData are required' },
        { status: 400 },
      );
    }

    // Check trip limit before creating
    try {
      const { tripService, subscriptionPlanService } = await import('@/lib/database');

      const activeTripsCount = await tripService.getActiveTripsCount(organisatieId);
      console.log('[api/trips] Active trips count:', activeTripsCount);

      const limits = await subscriptionPlanService.getLimitsForOrganisatie(organisatieId);
      console.log('[api/trips] Limits from subscription:', limits);
      console.log('[api/trips] maxActieveReizen value:', limits?.maxActieveReizen);
      console.log('[api/trips] maxActieveReizen type:', typeof limits?.maxActieveReizen);
      console.log('[api/trips] Comparison check:', {
        maxActieveReizen: limits?.maxActieveReizen,
        isUnlimited: limits?.maxActieveReizen === -1,
        isNotUnlimited: limits?.maxActieveReizen !== -1,
        activeTripsCount,
        shouldBlock:
          limits?.maxActieveReizen !== -1 && activeTripsCount >= (limits?.maxActieveReizen || 0),
      });

      if (limits) {
        // If maxActieveReizen is -1, it means unlimited
        if (limits.maxActieveReizen !== -1 && activeTripsCount >= limits.maxActieveReizen) {
          console.log('[api/trips] BLOCKING: Trip limit reached');
          return NextResponse.json(
            {
              error: 'TRIP_LIMIT_REACHED',
              maxActieveReizen: limits.maxActieveReizen,
              message: `Het maximum van ${limits.maxActieveReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`,
            },
            { status: 403 },
          );
        }
      } else {
        // No active subscription found - should not allow creating trips
        return NextResponse.json(
          {
            error: 'TRIP_LIMIT_REACHED',
            maxActieveReizen: 0,
            message: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.',
          },
          { status: 403 },
        );
      }
    } catch (error) {
      // If it's our custom error, re-throw it
      if (error instanceof Error && error.message.startsWith('TRIP_LIMIT_REACHED')) {
        const parts = error.message.split(':');
        const maxReizen = parts.length > 1 ? parts[1] : '0';
        return NextResponse.json(
          {
            error: 'TRIP_LIMIT_REACHED',
            maxActieveReizen: parseInt(maxReizen),
            message: `Het maximum van ${maxReizen} actieve reizen is bereikt. Nieuwe reizen kunnen niet worden aangemaakt. Neem contact op met uw accountmanager om uw licentie aan te passen.`,
          },
          { status: 403 },
        );
      }
      // For other errors, log but continue (don't block trip creation if limit check fails)
      console.error('[api/trips] Error checking trip limit:', error);
    }

    // Get default trip settings for this organization
    let defaultSettings = {
      max_groepsgrootte: 15,
      reis_publiceren_op_site: true,
      pushbericht_reisschema_wijziging: true,
      toon_reisschema_dagen_voor_vertrek: 7,
      stuur_survey_dagen_na_reis: 1,
      auto_deactiveer_pelgrims_dagen_na_reis: 14,
    };

    try {
      const { data: settings, error: settingsError } = await supabaseAdmin
        .from('trip_settings')
        .select('*')
        .eq('organisatie_id', organisatieId)
        .single();

      if (!settingsError && settings) {
        defaultSettings = {
          max_groepsgrootte: settings.max_groepsgrootte,
          reis_publiceren_op_site: true, // Default value (not in trip_settings)
          pushbericht_reisschema_wijziging: settings.pushbericht_reisschema_wijziging,
          toon_reisschema_dagen_voor_vertrek: settings.toon_reisschema_dagen_voor_vertrek,
          stuur_survey_dagen_na_reis: settings.stuur_survey_dagen_na_reis,
          auto_deactiveer_pelgrims_dagen_na_reis:
            settings.auto_deactiveer_pelgrims_dagen_na_reis ?? 14,
        };
        console.log('[api/trips] Using trip settings:', defaultSettings);
      } else {
        // Create default settings if they don't exist
        if (settingsError?.code === 'PGRST116') {
          const { data: newSettings } = await supabaseAdmin
            .from('trip_settings')
            .insert({
              organisatie_id: organisatieId,
              max_groepsgrootte: 15,
              pushbericht_reisschema_wijziging: true,
              toon_reisschema_dagen_voor_vertrek: 7,
              stuur_survey_dagen_na_reis: 1,
              auto_deactiveer_pelgrims_dagen_na_reis: 14,
            })
            .select()
            .single();

          if (newSettings) {
            defaultSettings.max_groepsgrootte = newSettings.max_groepsgrootte;
            defaultSettings.pushbericht_reisschema_wijziging =
              newSettings.pushbericht_reisschema_wijziging;
            defaultSettings.toon_reisschema_dagen_voor_vertrek =
              newSettings.toon_reisschema_dagen_voor_vertrek;
            defaultSettings.stuur_survey_dagen_na_reis = newSettings.stuur_survey_dagen_na_reis;
            defaultSettings.auto_deactiveer_pelgrims_dagen_na_reis =
              newSettings.auto_deactiveer_pelgrims_dagen_na_reis ?? 14;
          }
        }
      }
    } catch (error) {
      console.log('[api/trips] Error getting trip settings, using defaults:', error);
    }

    // Try to create trip with original reiscode, retry with unique code if duplicate
    let reiscode = formData.reiscode;
    let attempts = 0;
    const maxAttempts = 3;

    while (attempts < maxAttempts) {
      const tripData = {
        organisatie_id: organisatieId,
        reisnaam: formData.reisnaam,
        reiscode: reiscode,
        aantal_dagen: formData.aantal_dagen,
        status: formData.status || 'gepland',
        startdatum: formData.startdatum,
        einddatum: formData.einddatum,
        beschrijving: formData.beschrijving || null,
        begeleider_id: formData.begeleider_id || null,
        // Add trip-specific settings from organization defaults
        max_groepsgrootte: defaultSettings.max_groepsgrootte,
        reis_publiceren_op_site: defaultSettings.reis_publiceren_op_site,
        pushbericht_reisschema_wijziging: defaultSettings.pushbericht_reisschema_wijziging,
        toon_reisschema_dagen_voor_vertrek: defaultSettings.toon_reisschema_dagen_voor_vertrek,
        stuur_survey_dagen_na_reis: defaultSettings.stuur_survey_dagen_na_reis,
        auto_deactiveer_pelgrims_dagen_na_reis:
          defaultSettings.auto_deactiveer_pelgrims_dagen_na_reis,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };

      const { data, error } = await supabaseAdmin.from('trips').insert(tripData).select().single();

      if (error) {
        // Check if it's a duplicate key error for reiscode
        if (
          error.message &&
          error.message.includes(
            'duplicate key value violates unique constraint "trips_reiscode_key"',
          )
        ) {
          attempts++;
          if (attempts < maxAttempts) {
            // Generate a new unique reiscode
            const now = new Date();
            const randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
            reiscode = `UMR${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}${randomSuffix}`;
            console.log(`[api/trips] Retrying with new reiscode: ${reiscode}`);
            continue;
          }
        }
        console.error('[api/trips] Error creating trip:', error);
        return NextResponse.json(
          { error: 'Database error', details: error.message },
          { status: 500 },
        );
      }

      console.log('[api/trips] Trip created successfully:', data.id);
      return NextResponse.json({ trip: data }, { status: 201 });
    }

    return NextResponse.json(
      { error: 'Failed to create trip after multiple attempts' },
      { status: 500 },
    );
  } catch (error) {
    console.error('[api/trips] Unexpected error:', error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
