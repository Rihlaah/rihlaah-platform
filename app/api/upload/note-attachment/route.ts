import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase';
const supabaseAdmin = getSupabaseAdmin();
import { apiError, API_ERRORS } from '@/lib/helpers/api-error';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'Geen bestand ontvangen' }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/gif',
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          error: 'Alleen PDF, Word documenten en afbeeldingen zijn toegestaan',
        },
        { status: 400 },
      );
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        {
          error: 'Bestand is te groot. Maximum 10MB toegestaan',
        },
        { status: 400 },
      );
    }

    // Generate unique filename
    const timestamp = Date.now();
    const fileExtension = file.name.split('.').pop();
    const fileName = `note-attachment-${timestamp}.${fileExtension}`;

    // Convert file to buffer
    const buffer = Buffer.from(await file.arrayBuffer());

    // Upload to Supabase Storage
    const { data, error } = await supabaseAdmin.storage
      .from('note-attachments')
      .upload(fileName, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      return apiError('Upload mislukt', 500, error, 'note-attachment');
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage.from('note-attachments').getPublicUrl(fileName);

    return NextResponse.json({
      url: urlData.publicUrl,
      fileName: fileName,
    });
  } catch (error) {
    console.error('Error in note attachment upload:', error);
    return NextResponse.json(
      {
        error: 'Er is een fout opgetreden bij het uploaden',
      },
      { status: 500 },
    );
  }
}
