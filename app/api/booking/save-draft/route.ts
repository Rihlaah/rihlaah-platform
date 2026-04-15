import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { validateBody } from '@/lib/helpers/api-validation';
import { DraftValidationError, saveDraft } from '@/lib/services/booking/draft-service';
import { saveDraftSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const body = await req.json();
    const validation = validateBody(saveDraftSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const { token, pilgrims } = validation.data;
    const result = await saveDraft(token, pilgrims);

    return NextResponse.json({
      ok: true,
      booking_id: result.bookingId,
      pilgrims_updated: result.pilgrimsUpdated,
      message: 'Gegevens tijdelijk opgeslagen',
    });
  } catch (error) {
    if (error instanceof DraftValidationError) {
      return apiError(error.message, error.statusCode);
    }
    return apiError(API_ERRORS.INTERNAL, 500, error, 'save-draft');
  }
}
