import { NextResponse } from 'next/server';

import { z } from 'zod';

import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import { deleteRemovedTripPhotos } from '@/lib/services/upload/trip-photo-cleanup-service';

import type { NextRequest } from 'next/server';

// Card #757: the organizer's page calls this after the trip settings were saved,
// with the cover and gallery photos that were removed from the lists. The
// service deletes only what is a photo of this trip and no longer in use.

const MAX_URLS = 100;
const MAX_URL_LENGTH = 2048;

const cleanupRequestSchema = z.object({
  tripId: z.string().min(1),
  urls: z.array(z.string().max(MAX_URL_LENGTH)).max(MAX_URLS),
});

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const parsed = cleanupRequestSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: texts.uploadFailed }, { status: 400 });
    }

    await assertTripOwnership(parsed.data.tripId);

    const result = await deleteRemovedTripPhotos(parsed.data.tripId, parsed.data.urls);
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: texts.notFound }, { status: 404 });
    }
    return uploadErrorResponse(error, texts.uploadFailed, 'trip-photo-cleanup');
  }
}

export const POST = withFailedRequestLog('/api/upload/trip-photo/cleanup', handlePost);
