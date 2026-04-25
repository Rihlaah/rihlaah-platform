import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadNoteAttachment } from '@/lib/services/upload/upload-note-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand ontvangen' }, { status: 400 });
    }

    const result = await uploadNoteAttachment(file);

    return NextResponse.json({ url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'note-attachment',
    });
  }
}
