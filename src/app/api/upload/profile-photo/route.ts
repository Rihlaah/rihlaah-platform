import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadGuidePhoto } from '@/lib/services/upload/upload-guide-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const guideId = formData.get('guideId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!guideId) {
      return NextResponse.json({ error: 'Guide ID is vereist' }, { status: 400 });
    }

    const result = await uploadGuidePhoto({ guideId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'profile-photo',
    });
  }
}
