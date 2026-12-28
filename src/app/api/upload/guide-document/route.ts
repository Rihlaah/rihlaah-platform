import { NextResponse } from 'next/server';

import { isDocumentTypeMissing } from '@/lib/documents/document-type-required';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadFailureResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { uploadGuideDocument } from '@/lib/services/upload/upload-guide-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveGuideOrganizationId(guideId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', guideId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.documentUploadFailed);
    }
    const file = formData.get('file') as File;
    const guideId = formData.get('guideId') as string;
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string | null;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!guideId) {
      return NextResponse.json({ error: texts.guideIdRequired }, { status: 400 });
    }

    if (!documentName) {
      return NextResponse.json({ error: texts.documentNameRequired }, { status: 400 });
    }

    const organizationId = await resolveGuideOrganizationId(guideId);
    if (!organizationId) {
      return NextResponse.json({ error: texts.guideNotFound }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    if (isDocumentTypeMissing(documentType)) {
      return NextResponse.json({ error: texts.documentTypeRequired }, { status: 400 });
    }

    const { result, document } = await uploadGuideDocument({
      guideId,
      documentName,
      documentType,
      file,
    });

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    return uploadFailureResponse(error, {
      genericMessage: texts.documentUploadFailed,
      context: 'guide-document',
      tooLargeMessage: texts.documentTooLarge,
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/guide-document', handlePost);
