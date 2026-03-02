import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getSupabaseAdmin } from '@/lib/database';
import { apiError, API_ERRORS } from '@/lib/api-error';

import { createClient } from '@supabase/supabase-js';

import { getSupabaseAdmin } from '@/lib/database';

import type { NextRequest } from 'next/server';

const supabaseAdmin = getSupabaseAdmin();

export async function GET(req: NextRequest) {
  try {
    // Get query parameters
    const searchParams = req.nextUrl.searchParams;
    const startDate = searchParams.get('start_date');
    const endDate = searchParams.get('end_date');

    if (!startDate || !endDate) {
      return NextResponse.json({ error: 'start_date and end_date are required' }, { status: 400 });
    }

    // Get access token from Authorization header
    const authHeader = req.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      );
    }

    const accessToken = authHeader.substring(7);

    // Verify user with access token
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
    const supabase = createClient(supabaseUrl, supabaseAnonKey);

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(accessToken);

    if (authError || !user) {
      return apiError(API_ERRORS.UNAUTHORIZED, 401, authError, 'organizer-statistieken');
    }

    // Get user's organisation_id
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser || !dbUser.organisatie_id) {
      return NextResponse.json({ error: 'User organisation not found' }, { status: 403 });
    }

    // Call RPC function
    const { data: stats, error: rpcError } = await supabaseAdmin.rpc('rpc_get_organizer_stats', {
      p_org_id: dbUser.organisatie_id,
      p_start_date: startDate,
      p_end_date: endDate,
    });

    if (rpcError) {
      return apiError(API_ERRORS.INTERNAL, 500, rpcError, 'organizer-statistieken');
    }

    return NextResponse.json(stats);
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, error, 'organizer-statistieken');
  }
}
