import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import {
  uploadOrganizationHeaderImage,
  uploadOrganizationTripPhoto,
} from '@/lib/services/upload/upload-organization-service';
import { isTripPhotoKind } from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

// `kind` = `cover` or `gallery` stores one more default photo for the organisation's
// trips. Without `kind` the route keeps its old behaviour: one header image that
// replaces (and deletes) the previous one.
async function storePhoto(formData: FormData, organizationId: string, file: File) {
  const kind = formData.get('kind');
  return isTripPhotoKind(kind)
    ? uploadOrganizationTripPhoto({ organizationId, kind, file })
    : uploadOrganizationHeaderImage({ organizationId, file });
}

function hasUnknownKind(formData: FormData): boolean {
  const kind = formData.get('kind');
  return kind !== null && !isTripPhotoKind(kind);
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

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!organizationId) {
      return NextResponse.json({ error: texts.organizationIdRequired }, { status: 400 });
    }

    if (hasUnknownKind(formData)) {
      return NextResponse.json({ error: texts.uploadFailed }, { status: 400 });
    }

    await assertOrgMembership(organizationId);

    const result = await storePhoto(formData, organizationId, file);

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(texts.uploadFailed, 500, {
      error,
      context: 'organization-header-image',
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/organization-header-image', handlePost);
