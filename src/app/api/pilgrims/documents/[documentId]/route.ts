import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deletePilgrimDocument,
  DocumentNotFoundError,
} from '@/lib/services/pilgrim/pilgrim-document-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveDocumentPilgrimId(documentId: string): Promise<string> {
  const { data } = await getSupabaseAdmin()
    .from('pilgrim_documents')
    .select('pilgrim_id')
    .eq('id', documentId)
    .maybeSingle();

  if (!data) {
    throw new DocumentNotFoundError(documentId);
  }
  return data.pilgrim_id;
}

async function assertDocumentOrgAccess(documentId: string): Promise<void> {
  const pilgrimId = await resolveDocumentPilgrimId(documentId);
  const { data: pilgrim } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('organization_id')
    .eq('id', pilgrimId)
    .maybeSingle();

  if (!pilgrim) {
    throw new DocumentNotFoundError(documentId);
  }
  await assertOrgMembership(pilgrim.organization_id);
}

async function handleDelete(
  req: NextRequest,
  { params }: { params: Promise<{ documentId: string }> },
) {
  try {
    const { documentId } = await params;

    if (!documentId) {
      return NextResponse.json(
        { error: await serverMessage('required.documentId') },
        { status: 400 },
      );
    }

    await assertDocumentOrgAccess(documentId);
    await deletePilgrimDocument(documentId);
    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof DocumentNotFoundError) {
      return apiError(await serverMessage('errors.resourceNotFound'), 404, {
        error: error,
        context: 'pilgrims-documents-delete',
      });
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'pilgrims-documents-delete',
    });
  }
}

export const DELETE = withFailedRequestLog('/api/pilgrims/documents/[documentId]', handleDelete);
