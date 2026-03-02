import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { apiError, API_ERRORS } from '@/lib/api-error';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest } from 'next/server';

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
      return apiError(API_ERRORS.UNAUTHORIZED, 401, authError, 'subscription-plans/limits');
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
    const { hasAnyRole } = await import('@/lib/roleUtils');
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
    const { hasRole } = await import('@/lib/roleUtils');
    if (hasRole(dbUser.role, 'organisator') && dbUser.organisatie_id !== organisatieId) {
      return NextResponse.json(
        { error: 'Forbidden - Cannot access limits for other organisations' },
        { status: 403 },
      );
    }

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
      return apiError(API_ERRORS.INTERNAL, 500, error, 'subscription-plans/limits');
    }

    if (!data || data.length === 0) {
      return NextResponse.json({ limits: null });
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
      return NextResponse.json({ limits: null });
    }

    // Return limits
    const limits = {
      maxOrganisatoren: plan.organisatoren ?? 0,
      maxActieveReizen: plan.actieve_reizen ?? 0,
    };

    return NextResponse.json({ limits });
  } catch (error) {
    console.error('Error in GET /api/subscription-plans/limits:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
