import { NextResponse } from 'next/server';

import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts, type UploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertTripOwnership, TripNotFoundOrForbidden } from '@/lib/services/trip/trip-auth-guard';
import {
  isTripPhotoKind,
  uploadTripHeaderImage,
  uploadTripPhoto,
} from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

// Card #757: `kind` = `cover` or `gallery` stores one more photo of the trip under
// its own name. Without `kind` the route keeps its old behaviour: one cover that
// replaces (and deletes) the previous one.
async function storePhoto(formData: FormData, tripId: string, file: File) {
  const kind = formData.get('kind');
  return isTripPhotoKind(kind)
    ? uploadTripPhoto({ tripId, kind, file })
    : uploadTripHeaderImage({ tripId, file });
}

function hasUnknownKind(formData: FormData): boolean {
  const kind = formData.get('kind');
  return kind !== null && !isTripPhotoKind(kind);
}

function refuseUnknownKind(texts: UploadTexts) {
  return NextResponse.json({ error: texts.uploadFailed }, { status: 400 });
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.uploadFailed);
    }
    const file = formData.get('file') as File;
    const tripId = formData.get('tripId') as string;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!tripId) {
      return NextResponse.json({ error: texts.tripIdRequired }, { status: 400 });
    }

    if (hasUnknownKind(formData)) {
      return refuseUnknownKind(texts);
    }

    await assertTripOwnership(tripId);

    const result = await storePhoto(formData, tripId, file);

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: texts.notFound }, { status: 404 });
    }
    return uploadErrorResponse(error, texts.uploadFailed, 'trip-header-image');
  }
}

export const POST = withFailedRequestLog('/api/upload/trip-header-image', handlePost);
