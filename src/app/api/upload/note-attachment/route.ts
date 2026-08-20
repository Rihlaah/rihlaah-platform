import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { assertOrganizerOrAdminSession, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { uploadNoteAttachment } from '@/lib/services/upload/upload-note-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    await assertOrganizerOrAdminSession();

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand ontvangen' }, { status: 400 });
    }

    const result = await uploadNoteAttachment(file);

    return NextResponse.json({ url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    if (error instanceof OrgAccessError) {
      return NextResponse.json({ error: error.publicMessage }, { status: error.status });
    }
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'note-attachment',
    });
  }
}
