import { NextResponse } from 'next/server';

import { apiError } from '@/lib/helpers/api-error';
import { uploadRoomTypeImage } from '@/lib/services/upload/upload-trip-service';

import type { NextRequest } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const organizationId = formData.get('organizationId') as string;
    const roomTypeName = formData.get('roomTypeName') as string;
    const tripId = formData.get('tripId') as string | null;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!organizationId) {
      return NextResponse.json({ error: 'Organization ID is vereist' }, { status: 400 });
    }

    if (!roomTypeName) {
      return NextResponse.json({ error: 'Kamertype naam is vereist' }, { status: 400 });
    }

    const result = await uploadRoomTypeImage({ organizationId, roomTypeName, tripId, file });

    return NextResponse.json({ success: true, url: result.publicUrl, fileName: result.fileName });
  } catch (error) {
    return apiError('Er is een fout opgetreden bij het uploaden', 500, {
      error: error,
      context: 'room-type-image',
    });
  }
}
