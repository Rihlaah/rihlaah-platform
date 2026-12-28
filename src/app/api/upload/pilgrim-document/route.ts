import { NextResponse } from 'next/server';

import { isDocumentTypeMissing } from '@/lib/documents/document-type-required';
import { notAFormResponse, readFormData } from '@/lib/helpers/form-body';
import { uploadFailureResponse } from '@/lib/helpers/upload-error-response';
import { getUploadTexts, type UploadTexts } from '@/lib/i18n/server/upload-messages';
import { sendAlert } from '@/lib/monitoring/alert';
import { noteRouteError } from '@/lib/observability/failed-requests/failure-slot';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import { isDocumentTooLargeError } from '@/lib/repositories/secure-document-repository';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { UploadValidationError } from '@/lib/services/upload/file-upload-service';
import { uploadPilgrimDocument } from '@/lib/services/upload/upload-pilgrim-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

function reportUploadFailure(pilgrimId: string | undefined, reason: string): void {
  void sendAlert({
    severity: 'P2',
    eventKey: 'api.upload.pilgrim-document.unhandled',
    title: 'Unhandled error uploading a pilgrim document',
    context: { pilgrimId, reason },
  });
}

async function resolvePilgrimOrganizationId(pilgrimId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
    .maybeSingle();
  return data?.organization_id ?? null;
}

async function refuseUnlessOrganizationMember(
  pilgrimId: string,
  texts: UploadTexts,
): Promise<NextResponse | null> {
  const organizationId = await resolvePilgrimOrganizationId(pilgrimId);
  if (!organizationId) {
    return NextResponse.json({ error: texts.pilgrimNotFound }, { status: 404 });
  }
  await assertOrgMembership(organizationId);
  return null;
}

function refuseMissingField(
  fields: { file: File | null; pilgrimId: string | null; documentName: string | null },
  texts: UploadTexts,
): NextResponse | null {
  const missing = !fields.file
    ? texts.noFile
    : (!fields.pilgrimId && texts.pilgrimIdRequired) ||
      (!fields.documentName && texts.documentNameRequired);
  return missing ? NextResponse.json({ error: missing }, { status: 400 }) : null;
}

function isExpectedUploadRejection(error: unknown): boolean {
  return (
    error instanceof OrgAccessError ||
    error instanceof UploadValidationError ||
    isDocumentTooLargeError(error)
  );
}

async function handlePost(request: NextRequest) {
  const texts = await getUploadTexts();
  try {
    const formData = await readFormData(request);
    if (!formData) {
      return notAFormResponse(texts.documentUploadFailed);
    }
    const file = formData.get('file') as File;
    const pilgrimId = formData.get('pilgrimId') as string;
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string | null;

    const fieldRefusal = refuseMissingField({ file, pilgrimId, documentName }, texts);
    if (fieldRefusal) {
      return fieldRefusal;
    }

    const accessRefusal = await refuseUnlessOrganizationMember(pilgrimId, texts);
    if (accessRefusal) {
      return accessRefusal;
    }

    if (isDocumentTypeMissing(documentType)) {
      return NextResponse.json({ error: texts.documentTypeRequired }, { status: 400 });
    }

    const { result, document } = await uploadPilgrimDocument({
      pilgrimId,
      documentName,
      documentType,
      file,
    });

    if (!document) {
      reportUploadFailure(pilgrimId, 'save_failed');
      return NextResponse.json({ error: texts.documentSaveFailed }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    noteRouteError(error);
    if (!isExpectedUploadRejection(error)) {
      reportUploadFailure(undefined, 'exception');
    }
    return uploadFailureResponse(error, {
      genericMessage: texts.documentUploadFailed,
      context: 'pilgrim-document',
      tooLargeMessage: texts.documentTooLarge,
    });
  }
}

export const POST = withFailedRequestLog('/api/upload/pilgrim-document', handlePost);
