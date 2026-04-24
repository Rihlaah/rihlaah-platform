import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { overwritePilgrimDocument } from '@/lib/services/upload/upload-pilgrim-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const documentId = formData.get('documentId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!documentId) {
      return NextResponse.json({ error: 'Document ID is vereist' }, { status: 400 });
    }

    const { result, document } = await overwritePilgrimDocument({ documentId, file });

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    return apiError(
      'Er is een fout opgetreden bij het overschrijven van het document',
      500,
      error,
      'pilgrim-document-overwrite',
    );
  }
}
