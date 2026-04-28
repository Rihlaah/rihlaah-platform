import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { createAdminUser } from '@/lib/services/auth/admin-creator-service';
import { createAdminSchema } from '@/lib/validations';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validation = validateBody(createAdminSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await createAdminUser(validation.data);

    if (!result.success) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      message: 'Admin user created successfully',
      user: result.user,
    });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'create-admin' });
  }
}
