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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[subscription-plans] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[subscription-plans] Access token received, length:', accessToken.length);

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    console.log('[subscription-plans] User check:', { user: user?.id, error: authError?.message });

    if (authError || !user) {
      console.log('[subscription-plans] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Check if user is admin using admin client
    const { data: userData, error: userError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single();

    console.log('[subscription-plans] DB user check:', { userData, userError });

    const { hasRole } = await import('@/lib/roleUtils');
    if (userError || !userData || !hasRole(userData.role, 'admin')) {
      console.log('[subscription-plans] User is not admin:', userData?.role);
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Get current plan to compare
    const { data: currentPlan, error: planError } = await supabaseAdmin
      .from('subscription_plans')
      .select('actieve_reizen')
      .eq('id', id)
      .single();

    if (planError || !currentPlan) {
      return NextResponse.json({ error: 'Plan not found' }, { status: 404 });
    }

    // Check if actieve_reizen is being reduced
    if (body.actieve_reizen !== undefined && body.actieve_reizen !== null) {
      const currentValue = Number(currentPlan.actieve_reizen);
      const newValue = Number(body.actieve_reizen);

      if (currentValue !== -1 && newValue !== -1 && newValue < currentValue) {
        console.log(
          `⚠️ Reducing actieve_reizen from ${currentValue} to ${newValue} - checking for conflicts...`,
        );

        // Get all active subscriptions with this plan_id
        const { data: activeSubscriptions, error: subError } = await supabaseAdmin
          .from('organization_subscriptions')
          .select(
            `
            organisatie_id,
            organisatie:organisaties(id, bedrijfsnaam)
          `,
          )
          .eq('plan_id', id)
          .eq('status', 'actief');

        if (subError) {
          console.error('Error fetching active subscriptions:', subError);
          return NextResponse.json(
            { error: 'Database error', message: subError.message },
            { status: 500 },
          );
        }

        if (activeSubscriptions && activeSubscriptions.length > 0) {
          // Check each organization's active trips count
          const conflictingOrganisations: Array<{
            organisatieId: string;
            bedrijfsnaam: string;
            actieveReizen: number;
          }> = [];

          for (const subscription of activeSubscriptions) {
            const organisatieId = subscription.organisatie_id;
            const organisatie = Array.isArray(subscription.organisatie)
              ? subscription.organisatie[0]
              : subscription.organisatie;

            try {
              // Use admin client to get active trips count (bypasses RLS)
              const { count, error: countError } = await supabaseAdmin
                .from('trips')
                .select('id', { count: 'exact', head: true })
                .eq('organisatie_id', organisatieId)
                .in('status', ['op_reis', 'gepland']);

              if (countError) {
                console.error(`Error counting trips for organisatie ${organisatieId}:`, countError);
                continue;
              }

              const activeTripsCount = count || 0;
              const bedrijfsnaam = Array.isArray(organisatie)
                ? (organisatie[0] as any)?.bedrijfsnaam
                : (organisatie as any)?.bedrijfsnaam;

              console.log(
                `Organisatie ${bedrijfsnaam || organisatieId}: ${activeTripsCount} actieve reizen`,
              );

              if (activeTripsCount > newValue) {
                conflictingOrganisations.push({
                  organisatieId,
                  bedrijfsnaam: bedrijfsnaam || 'Onbekend',
                  actieveReizen: activeTripsCount,
                });
                console.log(
                  `❌ Conflict found: ${bedrijfsnaam} has ${activeTripsCount} actieve reizen (max would be ${newValue})`,
                );
              }
            } catch (error) {
              console.error(`Error checking active trips for organisatie ${organisatieId}:`, error);
              // Continue with other organisations even if one fails
            }
          }

          if (conflictingOrganisations.length > 0) {
            console.log(
              `🚫 BLOCKING update: ${conflictingOrganisations.length} conflicting organisations found`,
            );
            return NextResponse.json(
              {
                error: 'TRIP_LIMIT_REDUCTION_BLOCKED',
                conflictingOrganisations,
              },
              { status: 403 },
            );
          }
        }
      }
    }

    // If validation passes, proceed with update
    const { data, error } = await supabaseAdmin
      .from('subscription_plans')
      .update({
        ...body,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (error) {
      console.error('Supabase error:', error);
      return NextResponse.json(
        { error: 'Database error', message: error.message },
        { status: 500 },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error updating subscription plan:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
