import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { deleteAuthUser, findUserByEmail } from '@/lib/services/auth/auth-user-service';
import { deleteUserByEmailSchema, deleteUserByIdOrEmailSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json();
    const validation = validateBody(deleteUserByEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const user = await findUserByEmail(validation.data.email);
    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const result = await deleteAuthUser(user.id);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId: user.id });
  } catch (error) {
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
    const body = await request.json();
    const validation = validateBody(deleteUserByIdOrEmailSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const userIdToDelete = await resolveUserId(validation.data.userId, validation.data.email);
    if (!userIdToDelete) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const result = await deleteAuthUser(userIdToDelete);
    if (!result.success) {
      return NextResponse.json({ error: 'Failed to delete auth user' }, { status: 500 });
    }

    return NextResponse.json({ success: true, userId: userIdToDelete });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'delete-user' });
  }
}
