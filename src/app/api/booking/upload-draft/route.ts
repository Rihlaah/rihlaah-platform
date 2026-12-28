import { NextResponse } from 'next/server';

import { readFormData } from '@/lib/helpers/form-body';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { uploadDraft } from '@/lib/services/booking/booking-draft-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { NextRequest } from 'next/server';

// Card #703: the refusals are in the language of the request (the profile page sends it).
async function handlePost(req: NextRequest) {
  const { mapError, codeResponse } = await getRequestBookingErrors();
  try {
    const formData = await readFormData(req);
    if (!formData) {
      return codeResponse('VALIDATION_FAILED');
    }

    const result = await uploadDraft({
      token: formData.get('token') as string,
      bookingPilgrimId: formData.get('booking_pilgrim_id') as string,
      file: formData.get('file') as File,
    });

    return NextResponse.json(result);
  } catch (error) {
    return mapError(error, 'upload-draft');
  }
}

export const POST = withFailedRequestLog('/api/booking/upload-draft', handlePost);
