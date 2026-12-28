import { NextResponse } from 'next/server';

import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadFailureResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts } from '@/lib/i18n/server/upload-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { isDocumentTooLargeError } from '@/lib/repositories/secure-document-repository';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { overwritePilgrimDocument } from '@/lib/services/upload/upload-pilgrim-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolvePilgrimDocumentOrganizationId(documentId: string): Promise<string | null> {
  const { data: document } = await getSupabaseAdmin()
    .from('pilgrim_documents')
    .select('pilgrim_id')
    .eq('id', documentId)
    .maybeSingle();
  if (!document) {
    return null;
  }
  const { data: pilgrim } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', document.pilgrim_id)
    .maybeSingle();
  return pilgrim?.organization_id ?? null;
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  let documentId: string | undefined;
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.documentOverwriteFailed);
    }
    const file = formData.get('file') as File;
    documentId = formData.get('documentId') as string;

    if (!file) {
      return NextResponse.json({ error: texts.noFile }, { status: 400 });
    }

    if (!documentId) {
      return NextResponse.json({ error: texts.documentIdRequired }, { status: 400 });
    }

    const organizationId = await resolvePilgrimDocumentOrganizationId(documentId);
    if (!organizationId) {
      return NextResponse.json({ error: texts.documentNotFound }, { status: 404 });
    }
    await assertOrgMembership(organizationId);

    const { result, document } = await overwritePilgrimDocument({ documentId, file });

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    if (!(error instanceof OrgAccessError) && !isDocumentTooLargeError(error)) {
      void sendAlert({
        severity: 'P2',
        eventKey: 'api.upload.pilgrim-document-overwrite.unhandled',
        title: 'Unhandled error overwriting a pilgrim document',
        context: { documentId },
      });
    }
    return uploadFailureResponse(error, {
      genericMessage: texts.documentOverwriteFailed,
      context: 'pilgrim-document-overwrite',
      tooLargeMessage: texts.documentTooLarge,
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/pilgrim-document-overwrite', handlePost);
