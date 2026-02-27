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

export async function GET(req: NextRequest) {
  try {
    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      console.log('[admin/metrics] No authorization header found');
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix
    console.log('[admin/metrics] Access token received, length:', accessToken.length);

    // Create Supabase client to verify user with token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    // Verify user with access token
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    console.log('[admin/metrics] User check:', { user: user?.id, error: authError?.message });

    if (authError || !user) {
      console.log('[admin/metrics] Auth failed:', authError);
      return NextResponse.json(
        { error: 'Unauthorized', details: authError?.message },
        { status: 401 },
      );
    }

    // Check if user is admin using admin client
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('role')
      .eq('auth_user_id', user.id)
      .single();

    console.log('[admin/metrics] DB user check:', { dbUser, dbError });

    const { hasRole } = await import('@/lib/roleUtils');
    if (dbError || !dbUser || !hasRole(dbUser.role, 'admin')) {
      return NextResponse.json({ error: 'Unauthorized - Admin access required' }, { status: 403 });
    }

    console.log('[admin/metrics] Fetching metrics for admin:', user.id);

    // Fetch all metrics in parallel using admin client (bypasses RLS)
    const [organisatiesResult, organisatorenResult, pelgrimsResult, tripsResult, guidesResult] =
      await Promise.all([
        // Active organisaties count
        supabaseAdmin
          .from('organisaties')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'actief'),

        // Active organisatoren count
        supabaseAdmin
          .from('users')
          .select('*', { count: 'exact', head: true })
          .contains('role', ['organisator'])
          .eq('status', 'actief'),

        // Active pelgrims count
        supabaseAdmin
          .from('users')
          .select('*', { count: 'exact', head: true })
          .contains('role', ['pilgrim'])
          .eq('status', 'actief'),

        // Active trips count (status 'gepland' or 'op_reis')
        supabaseAdmin
          .from('trips')
          .select('*', { count: 'exact', head: true })
          .in('status', ['gepland', 'op_reis']),

        // Active guides count - count via users table (not guides table)
        supabaseAdmin
          .from('users')
          .select('*', { count: 'exact', head: true })
          .contains('role', ['guide'])
          .eq('status', 'actief'),
      ]);

    // Check for errors
    const errors = [
      organisatiesResult.error,
      organisatorenResult.error,
      pelgrimsResult.error,
      tripsResult.error,
      guidesResult.error,
    ].filter(Boolean);

    if (errors.length > 0) {
      console.error('[admin/metrics] Errors fetching metrics:', errors);
      return NextResponse.json(
        { error: 'Failed to fetch metrics', details: errors },
        { status: 500 },
      );
    }

    const metrics = {
      activeOrganisaties: organisatiesResult.count || 0,
      activeOrganisatoren: organisatorenResult.count || 0,
      activePelgrims: pelgrimsResult.count || 0,
      activeReizen: tripsResult.count || 0,
      activeBegeleiders: guidesResult.count || 0,
    };

    console.log('[admin/metrics] Metrics fetched:', metrics);

    return NextResponse.json(metrics);
  } catch (error) {
    console.error('[admin/metrics] Error:', error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
