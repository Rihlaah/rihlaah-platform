import { NextResponse } from 'next/server';

import { uploadErrorResponse } from '@/lib/helpers/upload-error-response';
import { sendAlert } from '@/lib/monitoring/alert';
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

export async function POST(request: NextRequest) {
  let documentId: string | undefined;
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    documentId = formData.get('documentId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!documentId) {
      return NextResponse.json({ error: 'Document ID is vereist' }, { status: 400 });
    }

    const organizationId = await resolvePilgrimDocumentOrganizationId(documentId);
    if (!organizationId) {
      return NextResponse.json({ error: 'Document niet gevonden' }, { status: 404 });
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
    return uploadErrorResponse(
      error,
      'Er is een fout opgetreden bij het overschrijven van het document',
      'pilgrim-document-overwrite',
    );
  }
}
