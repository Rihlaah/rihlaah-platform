import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { createTrip } from '@/lib/services/trip/trip-create-service';
import { createTripSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(createTripSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const { organizationId, formData } = validation.data;
    const authHeader = req.headers.get('authorization');

    const result = await createTrip({ authHeader, organizationId, formData });

    if (result.authError) {
      return NextResponse.json({ error: result.authError }, { status: result.authStatus ?? 401 });
    }

    if (result.limitError) {
      return NextResponse.json(
        { error: result.limitError.message, ...result.limitError },
        { status: 403 },
      );
    }

    if (result.validationError) {
      return NextResponse.json({ error: result.validationError }, { status: 400 });
    }

    return NextResponse.json({ trip: result.trip }, { status: 201 });
  } catch (error) {
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'trips' });
  }
}
