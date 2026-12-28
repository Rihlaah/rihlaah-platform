import { NextResponse } from 'next/server';

import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadFailureResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { uploadOrganizationIcon } from '@/lib/services/upload/upload-organization-service';

import type { NextRequest } from 'next/server';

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

    await assertOrgMembership(organizationId);

    const result = await uploadOrganizationIcon({ organizationId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return uploadFailureResponse(error, {
      genericMessage: texts.uploadFailed,
      context: 'organization-icon',
      tooLargeMessage: texts.documentTooLarge,
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/organization-icon', handlePost);
