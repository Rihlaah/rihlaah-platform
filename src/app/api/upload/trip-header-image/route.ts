import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadTripHeaderImage } from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const tripId = formData.get('tripId') as string;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!tripId) {
      return NextResponse.json({ error: 'Reis ID is vereist' }, { status: 400 });
    }

    const result = await uploadTripHeaderImage({ tripId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'trip-header-image',
    });
  }
}
