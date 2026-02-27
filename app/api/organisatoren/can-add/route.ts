import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { getSupabaseAdmin } from '@/lib/database';
import { hasAnyRole, hasRole } from '@/lib/roleUtils';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function GET(request: NextRequest) {
  try {
    // Get access token from Authorization header
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    );

    // Verify user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Get user from database
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return NextResponse.json(
        { error: 'Unauthorized - User not found in database' },
        { status: 401 },
      );
    }

    // Check if user is organisator or admin
    if (!hasAnyRole(dbUser.role, ['organisator', 'admin'])) {
      return NextResponse.json(
        { error: 'Unauthorized - Organisator or admin access required' },
        { status: 403 },
      );
    }

    // Get organisatie_id from query params or use user's organisatie_id
    const { searchParams } = new URL(request.url);
    const organisatieId = searchParams.get('organisatie_id') || dbUser.organisatie_id;

    if (!organisatieId) {
      return NextResponse.json({ error: 'organisatie_id is required' }, { status: 400 });
    }

    // Verify organisatie_id matches (unless admin)
    if (hasRole(dbUser.role, 'organisator') && dbUser.organisatie_id !== organisatieId) {
      return NextResponse.json(
        { error: 'Forbidden - Cannot check limits for other organisations' },
        { status: 403 },
      );
    }

    // Get current count of active organisators
    const { count, error: countError } = await supabaseAdmin
      .from('users')
      .select('*', { count: 'exact', head: true })
      .eq('organisatie_id', organisatieId)
      .contains('role', ['organisator'])
      .eq('status', 'actief');

    if (countError) {
      console.error('Error counting organisators:', countError);
      return NextResponse.json({ error: `Database error: ${countError.message}` }, { status: 500 });
    }

    const currentCount = count || 0;

    // Get subscription plan limits
    const { data, error } = await supabaseAdmin
      .from('organization_subscriptions')
      .select(
        `
        plan_id,
        status,
        subscription_plans!inner(
          organisatoren,
          actieve_reizen
        )
      `,
      )
      .eq('organisatie_id', organisatieId)
      .eq('status', 'actief')
      .order('start_datum', { ascending: false })
      .limit(1);

    if (error) {
      console.error('Supabase error:', error);
      return NextResponse.json({ error: `Database error: ${error.message}` }, { status: 500 });
    }

    if (!data || data.length === 0) {
      return NextResponse.json({
        canAdd: false,
        reason: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.',
      });
    }

    const subscription = data[0];

    // Handle different data structures from Supabase join
    let plan;
    if (Array.isArray(subscription.subscription_plans)) {
      plan = subscription.subscription_plans.length > 0 ? subscription.subscription_plans[0] : null;
    } else if (
      subscription.subscription_plans &&
      typeof subscription.subscription_plans === 'object'
    ) {
      plan = subscription.subscription_plans;
    } else {
      plan = null;
    }

    if (!plan) {
      return NextResponse.json({
        canAdd: false,
        reason: 'Geen actief abonnementsplan gevonden. Neem contact op met uw accountmanager.',
      });
    }

    // Check if maxOrganisatoren is -1 (unlimited) or if current count is less than limit
    const maxOrganisatoren = plan.organisatoren ?? 0;

    if (maxOrganisatoren === -1) {
      // Unlimited
      return NextResponse.json({
        canAdd: true,
        currentCount,
        maxOrganisatoren: -1,
      });
    }

    if (currentCount >= maxOrganisatoren) {
      return NextResponse.json({
        canAdd: false,
        reason: `Het maximum aantal organisatoren (${maxOrganisatoren}) voor dit abonnement is bereikt.`,
        currentCount,
        maxOrganisatoren,
      });
    }

    return NextResponse.json({
      canAdd: true,
      currentCount,
      maxOrganisatoren,
    });
  } catch (error) {
    console.error('Error in GET /api/organisatoren/can-add:', error);
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
