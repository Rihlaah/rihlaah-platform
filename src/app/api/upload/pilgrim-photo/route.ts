import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadPilgrimPhoto } from '@/lib/services/upload/upload-pilgrim-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const pilgrimId = formData.get('pilgrimId') as string;
    const skipCleanup = formData.get('skipCleanup') === 'true';

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!pilgrimId) {
      return NextResponse.json({ error: 'Pilgrim ID is vereist' }, { status: 400 });
    }

    const result = await uploadPilgrimPhoto({ pilgrimId, file, skipCleanup });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'pilgrim-photo',
    });
  }
}
