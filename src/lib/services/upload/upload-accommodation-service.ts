import { randomUUID } from 'node:crypto';

import {
  assertValidUploadFile,
  uploadFileToStorage,
} from '@/lib/services/upload/file-upload-service';
import {
  IMAGE_EXTENSIONS,
  TRIP_BUCKET,
  TRIP_IMAGE_VALIDATION,
} from '@/lib/services/upload/upload-trip-service';

import type { UploadResult } from '@/lib/services/upload/file-upload-service';

// Card #787: an accommodation image is stored like a trip cover photo (same
// public bucket, same checks, its own name, nothing deleted). The URL is saved
// when the organizer saves: on the trip's accommodation, or as the
// organisation's default in the booking settings.

export const ACCOMMODATION_IMAGE_FOLDER = 'accommodation-images';

/** Whose image it is: one accommodation of a trip, or the organisation's default. */
export type AccommodationImageOwner = { tripId: string } | { organizationId: string };

function fileNamePrefix(owner: AccommodationImageOwner): string {
  return 'tripId' in owner ? `trip_${owner.tripId}` : `org_${owner.organizationId}_default`;
}

export async function uploadAccommodationImage(params: {
  owner: AccommodationImageOwner;
  file: File;
}): Promise<UploadResult> {
  const { owner, file } = params;

  await assertValidUploadFile(file, TRIP_IMAGE_VALIDATION);

  const fileName = `${fileNamePrefix(owner)}_${randomUUID()}.${IMAGE_EXTENSIONS[file.type]}`;

  return uploadFileToStorage(file, {
    bucketName: TRIP_BUCKET,
    filePath: `${ACCOMMODATION_IMAGE_FOLDER}/${fileName}`,
  });
}
