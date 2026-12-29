import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  assertOrgMembership,
  assertTripOwnership,
  OrgAccessError,
  TripNotFoundOrForbidden,
} from '@/lib/services/trip/trip-auth-guard';
import { uploadRoomTypeImage } from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

async function assertRoomTypeImageOwnership(
  organizationId: string,
  tripId: string | null,
): Promise<void> {
  if (tripId) {
    await assertTripOwnership(tripId);
    return;
  }
  await assertOrgMembership(organizationId);
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.uploadFailed);
    }
    const file = formData.get('file') as File;
    const organizationId = formData.get('organizationId') as string;
    const roomTypeName = formData.get('roomTypeName') as string;
    const tripId = formData.get('tripId') as string | null;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!organizationId) {
      return NextResponse.json({ error: texts.organizationIdRequired }, { status: 400 });
    }

    if (!roomTypeName) {
      return NextResponse.json({ error: texts.roomTypeNameRequired }, { status: 400 });
    }

    await assertRoomTypeImageOwnership(organizationId, tripId);

    const result = await uploadRoomTypeImage({ organizationId, roomTypeName, tripId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: texts.notFound }, { status: 404 });
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(texts.uploadFailed, 500, {
      error: error,
      context: 'room-type-image',
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/room-type-image', handlePost);
