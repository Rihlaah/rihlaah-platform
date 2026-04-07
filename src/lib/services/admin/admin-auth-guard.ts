import { NextResponse } from 'next/server';

// eslint-disable-next-line no-restricted-imports -- needs anon client to verify bearer tokens
import { createClient } from '@supabase/supabase-js';

import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

const BEARER_PREFIX_LENGTH = 7;

interface AdminAuthSuccess {
  authorized: true;
  userId: string;
}

interface AdminAuthFailure {
  authorized: false;
  errorResponse: NextResponse;
}

type AdminAuthResult = AdminAuthSuccess | AdminAuthFailure;

function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.substring(BEARER_PREFIX_LENGTH);
}

async function verifyAccessToken(accessToken: string): Promise<string | null> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const supabase = createClient(supabaseUrl, supabaseAnonKey);

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(accessToken);

  if (error || !user) {
    return null;
  }

  return user.id;
}

async function checkAdminRole(authUserId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from('users')
    .select('role')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    return false;
  }

  return hasRole(data.role, 'admin');
}

export async function requireAdminAuth(authHeader: string | null): Promise<AdminAuthResult> {
  const token = extractBearerToken(authHeader);
  if (!token) {
    return {
      authorized: false,
      errorResponse: NextResponse.json(
        { error: 'Unauthorized - No authorization token found' },
        { status: 401 },
      ),
    };
  }

  const userId = await verifyAccessToken(token);
  if (!userId) {
    return {
      authorized: false,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }

  const isAdmin = await checkAdminRole(userId);
  if (!isAdmin) {
    return {
      authorized: false,
      errorResponse: NextResponse.json(
        { error: 'Unauthorized - Admin access required' },
        { status: 403 },
      ),
    };
  }

  return { authorized: true, userId };
}
