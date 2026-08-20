import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { sendAlert } from '@/lib/monitoring/alert';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import {
  deleteUser,
  LastAdminError,
  updateUser,
  UserNotFoundError,
  UserUpdateError,
} from '@/lib/services/user/user-manage-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { updateUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

async function resolveTargetUserOrg(userId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('organization_id')
    .eq('id', userId)
    .maybeSingle();

  if (error || !data) {
    throw new UserNotFoundError(userId);
  }
  return data.organization_id;
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let id: string | undefined;
  try {
    ({ id } = await params);
    const body = await req.json();
    const validation = validateBody(updateUserSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const organizationId = await resolveTargetUserOrg(id);
    await assertOrgMembership(organizationId);

    const result = await updateUser(id, validation.data);

    if (result.warning) {
      return NextResponse.json({ user: result.user, warning: result.warning });
    }
    return NextResponse.json({ user: result.user });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    if (error instanceof UserNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'users-patch' });
    }
    if (error instanceof UserUpdateError) {
      return NextResponse.json({ warning: error.warning });
    }
    void sendAlert({
      severity: 'P3',
      eventKey: 'api.users.update.unhandled',
      title: 'Unhandled error updating a user',
      context: { userId: id },
    });
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'users-patch' });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'User ID is required' }, { status: 400 });
    }

    const organizationId = await resolveTargetUserOrg(id);
    await assertOrgMembership(organizationId);

    await deleteUser(id);

    return NextResponse.json({
      success: true,
      message:
        'User deleted successfully. Auth user cleanup handled automatically by database trigger.',
    });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    if (error instanceof UserNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'users-delete' });
    }
    if (error instanceof LastAdminError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'users-delete' });
  }
}
