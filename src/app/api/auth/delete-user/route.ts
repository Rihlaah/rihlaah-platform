import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { deleteAuthUser, findUserByEmail } from '@/lib/services/auth/auth-user-service';
import {
  assertOrganizerOrAdminSession,
  assertOrgMembership,
  OrgAccessError,
} from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { deleteUserByEmailSchema, deleteUserByIdOrEmailSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

const USER_NOT_FOUND = { error: 'User not found' };

function orgAccessErrorResponse(error: OrgAccessError): NextResponse {
  return NextResponse.json({ error: error.publicMessage }, { status: error.status });
}

async function resolveTargetOrganizationId(authUserId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();
  if (error || !data) {
    return null;
  }
  return data.organization_id;
}

// Same 404 for "no such target" and "target belongs to another org" so the
// response never leaks whether an email/userId exists outside the caller's org.
async function isSameTenantAsCaller(targetAuthUserId: string): Promise<boolean> {
  const targetOrganizationId = await resolveTargetOrganizationId(targetAuthUserId);
  if (!targetOrganizationId) {
    return false;
  }
  try {
    await assertOrgMembership(targetOrganizationId);
    return true;
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return false;
    }
    throw error;
  }
}

async function resolveTenantScopedUserId(
  candidateAuthUserId: string | null,
): Promise<string | null> {
  if (!candidateAuthUserId) {
    return null;
  }
  return (await isSameTenantAsCaller(candidateAuthUserId)) ? candidateAuthUserId : null;
}

export async function DELETE(request: NextRequest) {
  try {
    await assertOrganizerOrAdminSession();

    const body = await request.json();
    const validation = validateBody(deleteUserByEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const targetUser = await findUserByEmail(validation.data.email);
    const userId = await resolveTenantScopedUserId(targetUser?.id ?? null);
    if (!userId) {
      return NextResponse.json(USER_NOT_FOUND, { status: 404 });
    }

    const result = await deleteAuthUser(userId);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return orgAccessErrorResponse(error);
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'delete-user' });
  }
}

async function resolveUserId(userId?: string, email?: string): Promise<string | null> {
  if (userId) {
    return userId;
  }

  if (!email) {
    return null;
  }

  const user = await findUserByEmail(email);
  return user?.id || null;
}

export async function POST(request: NextRequest) {
  try {
    await assertOrganizerOrAdminSession();

    const body = await request.json();
    const validation = validateBody(deleteUserByIdOrEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const candidateUserId = await resolveUserId(validation.data.userId, validation.data.email);
    const userId = await resolveTenantScopedUserId(candidateUserId);
    if (!userId) {
      return NextResponse.json(USER_NOT_FOUND, { status: 404 });
    }

    const result = await deleteAuthUser(userId);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return orgAccessErrorResponse(error);
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'delete-user' });
  }
}
