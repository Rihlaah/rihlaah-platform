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
    console.log('Pilgrim document upload API called');

    const formData = await request.formData();
    const file = formData.get('file') as File;
    const pilgrimId = formData.get('pilgrimId') as string;
    const documentName = formData.get('documentName') as string;
    const documentType = formData.get('documentType') as string;

    console.log('Form data received:', {
      hasFile: !!file,
      fileName: file?.name,
      fileSize: file?.size,
      pilgrimId,
      documentName,
      documentType,
    });

    if (!file) {
      console.error('No file provided');
      return NextResponse.json({ error: 'Geen bestand geüpload' }, { status: 400 });
    }

    if (!pilgrimId) {
      console.error('No pilgrim ID provided');
      return NextResponse.json({ error: 'Pilgrim ID is vereist' }, { status: 400 });
    }

    if (!documentName) {
      console.error('No document name provided');
      return NextResponse.json({ error: 'Document naam is vereist' }, { status: 400 });
    }

    // Validate file type - allow common document types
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

    // Validate file size (max 10MB for documents)
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      return NextResponse.json(
        {
          error: 'Bestand is te groot. Maximum grootte is 10MB',
        },
        { status: 400 },
      );
    }

    // Generate unique filename
    const fileExt = file.name.split('.').pop();
    const fileName = `${pilgrimId}_${Date.now()}_${documentName.replace(/[^a-zA-Z0-9]/g, '_')}.${fileExt}`;
    const filePath = `pilgrim-documents/${fileName}`;

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to Supabase Storage using admin client
    console.log('Attempting to upload to Supabase Storage:', { filePath, contentType: file.type });

    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('pilgrim-documents')
      .upload(filePath, buffer, {
        contentType: file.type,
        upsert: false,
      });

    console.log('Upload response:', { uploadData, uploadError });

    if (uploadError) {
      console.error('Upload error:', uploadError);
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

    // Add document record to database using admin client
    console.log('Adding document record to database:', {
      pilgrimId,
      documentName,
      documentType,
      publicUrl,
    });

    const { data: documentData, error: insertError } = await supabaseAdmin
      .from('pilgrim_documents')
      .insert({
        pilgrim_id: pilgrimId,
        document_name: documentName,
        document_url: publicUrl,
        document_type: documentType || null,
        upload_date: new Date().toISOString(),
      })
      .select()
      .single();

    console.log('Database insert response:', { documentData, insertError });

    if (insertError) {
      console.error('Insert error:', insertError);
      // Try to clean up uploaded file
      await supabaseAdmin.storage.from('pilgrim-documents').remove([filePath]);

      return NextResponse.json(
        {
          error: `Fout bij het opslaan van het document: ${insertError.message}`,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      success: true,
      document: documentData,
      url: publicUrl,
      fileName: fileName,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json(
      {
        error: 'Er is een fout opgetreden bij het uploaden van het document',
      },
      { status: 500 },
    );
  }
}
