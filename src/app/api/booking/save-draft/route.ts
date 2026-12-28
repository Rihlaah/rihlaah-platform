import { NextResponse } from 'next/server';

import { validateBodyInRequestLanguage } from '@/lib/helpers/api-validation';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { saveDraft } from '@/lib/services/booking/booking-draft-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';
import { saveDraftSchema } from '@/lib/validations';

import type { NextRequest } from 'next/server';

// Card #703: the refusals are in the language of the request (the profile page sends it).
async function handlePost(req: NextRequest) {
  const { mapError } = await getRequestBookingErrors();
  try {
    const body = await req.json();
    const validation = await validateBodyInRequestLanguage(saveDraftSchema, body);
    if (!validation.success) {
      return validation.response;
    }

    const result = await saveDraft(validation.data);
    return NextResponse.json(result);
  } catch (error) {
    return mapError(error, 'save-draft');
  }
}

export const POST = withFailedRequestLog('/api/booking/save-draft', handlePost);
