import { NextResponse } from 'next/server';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';
import {
  deleteGuideDocument,
  DocumentNotFoundError,
} from '@/lib/services/guide/guide-document-service';

import type { NextRequest } from 'next/server';

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ documentId: string }> },
) {
  try {
    const { documentId } = await params;

    if (!documentId) {
      return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });
    }

    await deleteGuideDocument(documentId);

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof DocumentNotFoundError) {
      return apiError(API_ERRORS.NOT_FOUND, 404, {
        error: error,
        context: 'guides-documents-delete',
      });
    }
    return apiError(API_ERRORS.INTERNAL, 500, { error: error, context: 'guides-documents-delete' });
  }
}
