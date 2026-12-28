import { NextResponse } from 'next/server';

import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadFailureResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { assertOrgMembership } from '@/lib/services/trip/trip-auth-guard';
import { overwriteGuideDocument } from '@/lib/services/upload/upload-guide-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveGuideDocumentOrganizationId(documentId: string): Promise<string | null> {
  const { data: document } = await getSupabaseAdmin()
    .from('guide_documents')
    .select('guide_id')
    .eq('id', documentId)
    .maybeSingle();
  if (!document) {
    return null;
  }
  const { data: guide } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', document.guide_id)
    .maybeSingle();
  return guide?.organization_id ?? null;
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.documentOverwriteFailed);
    }
    const file = formData.get('file') as File;
    const documentId = formData.get('documentId') as string;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!documentId) {
      return NextResponse.json({ error: texts.documentIdRequired }, { status: 400 });
    }

    const organizationId = await resolveGuideDocumentOrganizationId(documentId);
    if (!organizationId) {
      return NextResponse.json({ error: texts.documentNotFound }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const { result, document } = await overwriteGuideDocument({ documentId, file });

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    return uploadFailureResponse(error, {
      genericMessage: texts.documentOverwriteFailed,
      context: 'guide-document-overwrite',
      tooLargeMessage: texts.documentTooLarge,
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/guide-document-overwrite', handlePost);
