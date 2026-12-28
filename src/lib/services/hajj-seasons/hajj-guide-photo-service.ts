import 'server-only';

import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import {
  assertValidUploadFile,
  buildFileName,
  FIVE_MB,
  IMAGE_TYPES,
  uploadFileToStorage,
} from '@/lib/services/upload/file-upload-service';

// A guide of a Hajj season gets a photo. It goes to the public bucket of the organisation images
// (no SVG: inline markup could carry scripts) and the season keeps the returned https address.

const GUIDE_PHOTO_BUCKET = 'organization-logos';
const GUIDE_PHOTO_VALIDATION = {
  allowedTypes: IMAGE_TYPES,
  maxSizeBytes: FIVE_MB,
  typeErrorMessage: 'Alleen JPEG, PNG en WebP bestanden zijn toegestaan',
  sizeErrorMessage: 'Bestand is te groot. Maximum grootte is 5MB',
};

interface GuidePhotoRequest {
  authHeader: string | null;
  organizationId?: string | null;
  file: File;
}

export async function uploadHajjGuidePhoto(request: GuidePhotoRequest): Promise<string> {
  const { organizationId } = await authenticateOrganizer(
    request.authHeader,
    request.organizationId,
  );
  await assertValidUploadFile(request.file, GUIDE_PHOTO_VALIDATION);
  const result = await uploadFileToStorage(request.file, {
    bucketName: GUIDE_PHOTO_BUCKET,
    filePath: `hajj-guides/${buildFileName(organizationId, request.file.name)}`,
  });
  return result.publicUrl;
}
