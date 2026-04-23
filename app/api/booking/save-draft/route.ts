import { NextResponse } from 'next/server';

import { validateBody } from '@/lib/helpers/api-validation';
import { saveDraft } from '@/lib/services/booking/booking-draft-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { saveDraftSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateBody(saveDraftSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await saveDraft(validation.data);
    return NextResponse.json(result);
  } catch (error) {
    return mapBookingErrorToResponse(error, 'save-draft');
  }
}
