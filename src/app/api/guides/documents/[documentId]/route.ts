import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { withFailedRequestLog } from '@/lib/observability/failed-requests/with-failed-request-log';
import {
  deleteGuideDocument,
  DocumentNotFoundError,
} from '@/lib/services/guide/guide-document-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { NextRequest } from 'next/server';

async function resolveDocumentGuideId(documentId: string): Promise<string> {
  const { data } = await getSupabaseAdmin()
    .from('guide_documents')
    .select('guide_id')
    .eq('id', documentId)
    .maybeSingle();

  if (!data) {
    throw new DocumentNotFoundError(documentId);
  }
  return data.guide_id;
}

async function assertDocumentOrgAccess(documentId: string): Promise<void> {
  const guideId = await resolveDocumentGuideId(documentId);
  const { data: guide } = await getSupabaseAdmin()
    .from('guides')
    .select('organization_id')
    .eq('id', guideId)
    .maybeSingle();

  if (!guide || !guide.organization_id) {
    throw new DocumentNotFoundError(documentId);
  }
  await assertOrgMembership(guide.organization_id);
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
    await deleteGuideDocument(documentId);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof DocumentNotFoundError) {
      return apiError(await serverMessage('errors.resourceNotFound'), 404, {
        error: error,
        context: 'guides-documents-delete',
      });
    }
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError(await serverMessage('errors.internal'), 500, {
      error: error,
      context: 'guides-documents-delete',
    });
  }
}

export const DELETE = withFailedRequestLog('/api/guides/documents/[documentId]', handleDelete);
