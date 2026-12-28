import { NextResponse } from 'next/server';

import { readFormData } from '@/lib/helpers/form-body';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { uploadPassportPhotoDraft } from '@/lib/services/booking/booking-photo-draft-service';
import { getRequestBookingErrors } from '@/lib/services/booking/request-booking-errors';

import type { NextRequest } from 'next/server';

// Card #605: the passport photo of complete-profile (profile token, no login).
// Card #703: the refusals are in the language of the request.
async function handlePost(req: NextRequest) {
  const { mapError, codeResponse } = await getRequestBookingErrors();
  try {
    const formData = await readFormData(req);
    if (!formData) {
      return codeResponse('VALIDATION_FAILED');
    }
    const result = await uploadPassportPhotoDraft({
      token: formData.get('token') as string,
      bookingPilgrimId: formData.get('booking_pilgrim_id') as string,
      file: formData.get('file') as File,
    });
    return NextResponse.json(result);
  } catch (error) {
    return mapError(error, 'upload-photo');
  }
}

export const POST = withFailedRequestLog('/api/booking/upload-photo', handlePost);
