import { NextResponse } from 'next/server';

import { uploadDraft } from '@/lib/services/booking/booking-draft-service';
import { mapBookingErrorToResponse } from '@/lib/services/booking/booking-error-mapper';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();

    const result = await uploadDraft({
      token: formData.get('token') as string,
      bookingPilgrimId: formData.get('booking_pilgrim_id') as string,
      file: formData.get('file') as File,
    });

    return NextResponse.json(result);
  } catch (error) {
    return mapBookingErrorToResponse(error, 'upload-draft');
  }
}
