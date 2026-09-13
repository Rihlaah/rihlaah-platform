import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { rateLimit } from '@/lib/helpers/rate-limit';
import { hasRole } from '@/lib/helpers/role-utils';
import { createOrganizationWithOrganizersAndUsers } from '@/lib/services/organization/organization-create-service';
import { OrganizationBusinessRuleError } from '@/lib/services/organization/organization-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createOrganizationWithOrganizersSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const GENERIC_ERROR = 'Er is een fout opgetreden bij het opslaan van de organisatie.';

interface CallerDbUser {
  id: string;
  role: string[];
}

// Resolves the caller's db user (id + role) from the authenticated session
// cookie only, so created_by is never trusted from the body. Middleware
// already gated /api/admin/* to active admins; the role check here is
// defense-in-depth against a bypass of that gate.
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

export async function POST(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const { success: allowed } = rateLimit(
      `admin-organisaties:${ip}`,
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

    const body = await request.json();
    const validation = validateBody(createOrganizationWithOrganizersSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await createOrganizationWithOrganizersAndUsers({
      organization: validation.data.organization,
      organizers: validation.data.organizers,
      createdBy: caller.id,
    });

    return NextResponse.json({
      organizationId: result.organization.id,
      organizersCreated: result.organizers.length,
      usersCreated: result.users.length,
    });
  } catch (error) {
    if (error instanceof OrganizationBusinessRuleError) {
      // Business-rule rejections carry curated Dutch messages meant for the
      // admin UI; only unexpected errors stay generic.
      return apiError(error.message, 422);
    }
    return apiError(GENERIC_ERROR, 500, { error, context: 'admin-organisaties' });
  }
}
