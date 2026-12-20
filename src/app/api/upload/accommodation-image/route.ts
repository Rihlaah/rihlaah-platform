import { NextResponse } from 'next/server';

import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import {
  assertOrgMembership,
  assertTripOwnership,
  OrgAccessError,
  TripNotFoundOrForbidden,
} from '@/lib/services/trip/trip-auth-guard';
import { uploadAccommodationImage } from '@/lib/services/upload/upload-accommodation-service';

import type { AccommodationImageOwner } from '@/lib/booking-settings/accommodation-image';
import type { NextRequest } from 'next/server';

// Card #787: `tripId` = the image of one accommodation of that trip;
// `organizationId` = the organisation's default accommodation image. Exactly one
// of them. The same organizer guards as the trip cover photo and the
// organisation's header image.

function ownerOf(formData: FormData): AccommodationImageOwner | null {
  const tripId = formData.get('tripId');
  const organizationId = formData.get('organizationId');
  const hasTrip = typeof tripId === 'string' && tripId !== '';
  const hasOrganization = typeof organizationId === 'string' && organizationId !== '';
  if (hasTrip === hasOrganization) {
    return null;
  }
  return hasTrip ? { tripId: tripId as string } : { organizationId: organizationId as string };
}

async function assertMayUpload(owner: AccommodationImageOwner): Promise<void> {
  if ('tripId' in owner) {
    await assertTripOwnership(owner.tripId);
    return;
  }
  await assertOrgMembership(owner.organizationId);
}

export async function POST(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }
    const owner = ownerOf(formData);
    if (!owner) {
      return NextResponse.json({ error: texts.tripIdRequired }, { status: 400 });
    }

    await assertMayUpload(owner);

    const result = await uploadAccommodationImage({ owner, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof TripNotFoundOrForbidden) {
      return NextResponse.json({ error: texts.notFound }, { status: 404 });
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return uploadErrorResponse(error, texts.uploadFailed, 'accommodation-image');
  }
}
