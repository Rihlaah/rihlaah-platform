import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { sendAlert } from '@/lib/monitoring/alert';
import {
  deleteUser,
  LastAdminError,
  updateUser,
  UserNotFoundError,
  UserUpdateError,
} from '@/lib/services/user/user-manage-service';
import { updateUserSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  let id: string | undefined;
  try {
    ({ id } = await params);
    const body = await req.json();
    const validation = validateBody(updateUserSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await updateUser(id, validation.data);

    if (result.warning) {
      return NextResponse.json({ user: result.user, warning: result.warning });
    }
    return NextResponse.json({ user: result.user });
  } catch (error) {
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

    await deleteUser(id);

    return NextResponse.json({
      success: true,
      message:
        'User deleted successfully. Auth user cleanup handled automatically by database trigger.',
    });
  } catch (error) {
    if (error instanceof UserNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, { error: error, context: 'users-delete' });
    }
    if (error instanceof LastAdminError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'users-delete' });
  }
}
