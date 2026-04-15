import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import { DraftValidationError, uploadDraftDocument } from '@/lib/services/booking/draft-service';

import type { NextRequest } from 'next/server';

export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const formData = await req.formData();
    const token = formData.get('token') as string;
    const bookingPilgrimId = formData.get('booking_pilgrim_id') as string;
    const file = formData.get('file') as File;

    if (!token || typeof token !== 'string') {
      return apiError('Token is required', 400);
    }
    if (!bookingPilgrimId || typeof bookingPilgrimId !== 'string') {
      return apiError('Booking pilgrim ID is required', 400);
    }
    if (!file) {
      return apiError('Geen bestand geüpload', 400);
    }

    const result = await uploadDraftDocument({ token, bookingPilgrimId, file });

    return NextResponse.json({
      success: true,
      url: result.url,
      fileName: result.fileName,
      filePath: result.filePath,
    });
  } catch (error) {
    if (error instanceof DraftValidationError) {
      return apiError(error.message, error.statusCode);
    }
    return apiError(API_ERRORS.INTERNAL, 500, error, 'upload-draft');
  }
}
