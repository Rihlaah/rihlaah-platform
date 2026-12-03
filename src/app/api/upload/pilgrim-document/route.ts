import { NextResponse } from 'next/server';

import {
  DOCUMENT_TYPE_REQUIRED_MESSAGE,
  isDocumentTypeMissing,
} from '@/lib/documents/document-type-required';
import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { sendAlert } from '@/lib/monitoring/alert';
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

async function refuseUnlessOrganizationMember(pilgrimId: string): Promise<NextResponse | null> {
  const organizationId = await resolvePilgrimOrganizationId(pilgrimId);
  if (!organizationId) {
    return NextResponse.json({ error: 'Pelgrim niet gevonden' }, { status: 404 });
  }
  await assertOrgMembership(organizationId);
  return null;
}

function isExpectedUploadRejection(error: unknown): boolean {
  return (
    error instanceof OrgAccessError ||
    error instanceof UploadValidationError ||
    isDocumentTooLargeError(error)
  );
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const pilgrimId = formData.get('pilgrimId') as string;
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!pilgrimId) {
      return NextResponse.json({ error: 'Pilgrim ID is vereist' }, { status: 400 });
    }

    if (!documentName) {
      return NextResponse.json({ error: 'Document naam is vereist' }, { status: 400 });
    }

    const accessRefusal = await refuseUnlessOrganizationMember(pilgrimId);
    if (accessRefusal) {
      return accessRefusal;
    }

    if (isDocumentTypeMissing(documentType)) {
      return NextResponse.json({ error: DOCUMENT_TYPE_REQUIRED_MESSAGE }, { status: 400 });
    }

    const { result, document } = await uploadPilgrimDocument({
      pilgrimId,
      documentName,
      documentType,
      file,
    });

    if (!document) {
      reportUploadFailure(pilgrimId, 'save_failed');
      return NextResponse.json({ error: 'Document opslaan is mislukt' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    if (!isExpectedUploadRejection(error)) {
      reportUploadFailure(undefined, 'exception');
    }
    return uploadErrorResponse(
      error,
      'Er is een fout opgetreden bij het uploaden van het document',
      'pilgrim-document',
    );
  }
}
