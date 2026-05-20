import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadPilgrimDocument } from '@/lib/services/upload/upload-pilgrim-service';

import type { NextRequest } from 'next/server';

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

    const { result, document } = await uploadPilgrimDocument({
      pilgrimId,
      documentName,
      documentType,
      file,
    });

    if (!document) {
      console.error('[pilgrim-document] upload returned no document', { pilgrimId });
      return NextResponse.json({ error: 'Document opslaan is mislukt' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      document,
      url: result.publicUrl,
      fileName: result.fileName,
    });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden van het document', 500, {
      error,
      context: 'pilgrim-document',
    });
  }
}
