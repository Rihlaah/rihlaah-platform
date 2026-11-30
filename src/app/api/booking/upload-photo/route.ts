import { NextResponse } from 'next/server';

import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';
import { uploadPassportPhotoDraft } from '@/lib/services/booking/booking-photo-draft-service';

import type { NextRequest } from 'next/server';

// Card #605: the passport photo of complete-profile (profile token, no login).
export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const result = await uploadPassportPhotoDraft({
      token: formData.get('token') as string,
      bookingPilgrimId: formData.get('booking_pilgrim_id') as string,
      file: formData.get('file') as File,
    });
    return NextResponse.json(result);
  } catch (error) {
    return mapBookingErrorToResponse(error, 'upload-photo');
  }
}
