import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { hasRole } from '@/lib/helpers/role-utils';
import {
  deleteOrganization,
  OrganizationNotFoundError,
} from '@/lib/services/organization/organization-manage-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

import type { NextRequest } from 'next/server';

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

interface CallerDbUser {
  id: string;
  role: string[];
}

// Cookie-session admin check, defense-in-depth alongside middleware's
// /api/admin/* gate (see src/middleware.ts).
async function resolveCallerDbUser(): Promise<CallerDbUser | null> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data } = await getSupabaseAdmin()
    .from('users')
    .select('id, role')
    .eq('auth_user_id', user.id)
    .maybeSingle();

  return (data as CallerDbUser | null) ?? null;
}

// Lives under /api/admin/* so middleware gates it to active admins (see
// src/middleware.ts). Deleting the organization row cascades to its children
// via ON DELETE CASCADE foreign keys.
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success: allowed } = rateLimit(
      `admin-organisaties-delete:${ip}`,
      RATE_LIMIT_MAX,
      RATE_LIMIT_WINDOW_MS,
    );
    if (!allowed) {
      return apiError(API_ERRORS.RATE_LIMITED, 429);
    }

    const caller = await resolveCallerDbUser();
    if (!caller || !hasRole(caller.role, 'admin')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Organization ID is required' }, { status: 400 });
    }

    await deleteOrganization(id);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof OrganizationNotFoundError) {
      return NextResponse.json({ error: 'Organization not found' }, { status: 404 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error, context: 'admin-organisaties-delete' });
  }
}
