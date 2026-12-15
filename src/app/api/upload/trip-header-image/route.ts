import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { uploadTripHeaderImage } from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const tripId = formData.get('tripId') as string;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!tripId) {
      return NextResponse.json({ error: texts.tripIdRequired }, { status: 400 });
    }

    await assertTripOwnership(tripId);

    const result = await uploadTripHeaderImage({ tripId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: texts.notFound }, { status: 404 });
    }
    return apiError(texts.uploadFailed, 500, {
      error: error,
      context: 'trip-header-image',
    });
  }
}
