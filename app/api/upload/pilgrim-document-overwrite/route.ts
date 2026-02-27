import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

const supabase = createClient(supabaseUrl, supabaseAnonKey);
const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function POST(request: NextRequest) {
  try {
    console.log('Pilgrim document overwrite API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const documentId = formData.get('documentId') as string;

    console.log('Form data received:', {
      hasFile: !!file,
      fileName: file?.name,
      fileSize: file?.size,
      documentId,
    });

    if (!file) {
      console.error('No file provided');
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!documentId) {
      console.error('No document ID provided');
      return NextResponse.json({ error: 'Document ID is vereist' }, { status: 400 });
    }

    // Validate file type
    const allowedTypes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];

    if (!allowedTypes.includes(file.type)) {
      return NextResponse.json(
        {
          error: 'Alleen PDF, afbeeldingen, Word en Excel bestanden zijn toegestaan',
        },
        { status: 400 },
      );
    }

    // Validate file size (max 10MB)
    const maxSize = 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json(
        {
          error: 'Bestand is te groot. Maximum grootte is 10MB',
        },
        { status: 400 },
      );
    }

    // Get existing document
    const { data: existingDocument, error: fetchError } = await supabaseAdmin
      .from('pilgrim_documents')
      .select('id, pilgrim_id, document_name, document_url')
      .eq('id', documentId);

    if (fetchError) {
      return NextResponse.json(
        {
          error: `Database error: ${fetchError.message}`,
        },
        { status: 500 },
      );
    }

    if (!existingDocument || existingDocument.length === 0) {
      return NextResponse.json(
        {
          error: 'Document niet gevonden',
        },
        { status: 404 },
      );
    }

    const document = existingDocument[0];

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${document.pilgrim_id}_${Date.now()}_${document.document_name.replace(/[^a-zA-Z0-9]/g, '_')}.${fileExt}`;
    const filePath = `pilgrim-documents/${fileName}`;

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to Supabase Storage
    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('pilgrim-documents')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json(
        {
          error: `Fout bij het uploaden van het document: ${uploadError.message}`,
        },
        { status: 500 },
      );
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('pilgrim-documents')
      .getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // Update document record
    const { data: updatedDocument, error: updateError } = await supabaseAdmin
      .from('pilgrim_documents')
      .update({
        document_url: publicUrl,
        upload_date: new Date().toISOString(),
      })
      .eq('id', documentId)
      .select();

    if (updateError) {
      // Clean up uploaded file
      await supabaseAdmin.storage.from('pilgrim-documents').remove([filePath]);

      return NextResponse.json(
        {
          error: `Fout bij het bijwerken van het document: ${updateError.message}`,
        },
        { status: 500 },
      );
    }

    if (!updatedDocument || updatedDocument.length === 0) {
      return NextResponse.json(
        {
          error: 'Document niet gevonden voor update',
        },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      document: updatedDocument[0],
      url: publicUrl,
      fileName: fileName,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      {
        error: 'Er is een fout opgetreden bij het overschrijven van het document',
      },
      { status: 500 },
    );
  }
}
