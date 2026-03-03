import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { guideService } from '@/lib/database';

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
    console.log('Guide document overwrite API called');

    // Test database connection
    const { data: testData, error: testError } = await supabaseAdmin
      .from('guide_documents')
      .select('count')
      .limit(1);

    console.log('Database connection test:', { testData, testError });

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

    // Get existing document to get guide_id and document_name
    console.log('Fetching existing document with ID:', documentId);

    // First, let's check if the document exists at all
    const { data: allDocuments, error: allDocsError } = await supabaseAdmin
      .from('guide_documents')
      .select('id, guide_id, document_name')
      .limit(10);

    console.log('All documents in database (first 10):', { allDocuments, allDocsError });

    const { data: existingDocument, error: fetchError } = await supabaseAdmin
      .from('guide_documents')
      .select('id, guide_id, document_name, document_url')
      .eq('id', documentId);

    console.log('Existing document query result:', { existingDocument, fetchError });

    if (fetchError) {
      console.error('Error fetching existing document:', fetchError);
      return NextResponse.json(
        {
          error: `Database error: ${fetchError.message}`,
        },
        { status: 500 },
      );
    }

    if (!existingDocument || existingDocument.length === 0) {
      console.error('No document found with ID:', documentId);
      return NextResponse.json(
        {
          error: 'Document niet gevonden',
        },
        { status: 404 },
      );
    }

    if (existingDocument.length > 1) {
      console.error('Multiple documents found with ID:', documentId);
      return NextResponse.json(
        {
          error: 'Meerdere documenten gevonden met hetzelfde ID',
        },
        { status: 500 },
      );
    }

    const document = existingDocument[0];
    console.log('Found document:', document);

    // Generate unique filename (keep same structure but with new timestamp)
    const fileExt = file.name.split('.').pop();
    const fileName = `${document.guide_id}_${Date.now()}_${document.document_name.replace(/[^a-zA-Z0-9]/g, '_')}.${fileExt}`;
    const filePath = `guide-documents/${fileName}`;

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to Supabase Storage using admin client
    console.log('Attempting to upload to Supabase Storage:', { filePath, contentType: file.type });

    const { data: uploadData, error: uploadError } = await supabaseAdmin.storage
      .from('guide-documents')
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
    const { data: urlData } = supabaseAdmin.storage.from('guide-documents').getPublicUrl(filePath);

    const publicUrl = urlData.publicUrl;

    // Update document record with new file URL and timestamp
    console.log('Updating document record with new file URL:', { documentId, publicUrl });

    try {
      // Update document directly in database instead of using service
      console.log('Updating document directly in database:', { documentId, publicUrl });

      const { data: updatedDocument, error: updateError } = await supabaseAdmin
        .from('guide_documents')
        .update({
          document_url: publicUrl,
          upload_date: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', documentId)
        .select();

      console.log('Direct database update result:', { updatedDocument, updateError });

      if (updateError) {
        console.error('Error updating document in database:', updateError);
        throw new Error(`Database error: ${updateError.message}`);
      }

      if (!updatedDocument || updatedDocument.length === 0) {
        console.error('No document updated with ID:', documentId);
        throw new Error('Document niet gevonden voor update');
      }

      console.log('Document updated successfully:', updatedDocument[0]);

      return NextResponse.json({
        success: true,
        document: updatedDocument[0],
        url: publicUrl,
        fileName: fileName,
      });
    } catch (updateError) {
      console.error('Error updating document in database:', updateError);

      // Try to clean up uploaded file
      try {
        await supabaseAdmin.storage.from('guide-documents').remove([filePath]);
      } catch (cleanupError) {
        console.error('Error cleaning up uploaded file:', cleanupError);
      }

      return NextResponse.json(
        {
          error: `Fout bij het bijwerken van het document: ${updateError instanceof Error ? updateError.message : 'Onbekende fout'}`,
        },
        { status: 500 },
      );
    }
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
