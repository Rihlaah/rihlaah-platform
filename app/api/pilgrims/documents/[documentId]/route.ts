import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import type { NextRequest} from 'next/server';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as string;
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;

const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ documentId: string }> },
) {
  try {
    const { documentId } = await params;

    if (!documentId) {
      return NextResponse.json({ error: 'Document ID is required' }, { status: 400 });
    }

    console.log('[api/pilgrims/documents] Deleting document with ID:', documentId);

    // First, get the document to find the document_url for storage cleanup
    const { data: document, error: fetchError } = await supabaseAdmin
      .from('pilgrim_documents')
      .select('document_url')
      .eq('id', documentId)
      .single();

    if (fetchError) {
      console.error('[api/pilgrims/documents] Error fetching document:', fetchError);
      return NextResponse.json(
        { error: `Failed to find document: ${fetchError.message}` },
        { status: 404 },
      );
    }

    if (!document) {
      return NextResponse.json({ error: 'Document not found' }, { status: 404 });
    }

    // Delete storage file if document_url exists
    if (document.document_url) {
      try {
        console.log('[api/pilgrims/documents] Document URL:', document.document_url);

        // Helper function to extract file path from URL
        const extractFilePathFromUrl = (url: string, bucketName: string): string | null => {
          if (!url) {return null;}
          try {
            // Try format: /public/{bucket}/{path}
            const publicPath = `/public/${bucketName}/`;
            const publicIndex = url.indexOf(publicPath);
            if (publicIndex !== -1) {
              const extracted = url.substring(publicIndex + publicPath.length);
              const queryIndex = extracted.indexOf('?');
              const path = queryIndex !== -1 ? extracted.substring(0, queryIndex) : extracted;
              console.log('[api/pilgrims/documents] Extracted path (public format):', path);
              return path;
            }

            // Try format: /sign/{bucket}/{path}
            const signPath = `/sign/${bucketName}/`;
            const signIndex = url.indexOf(signPath);
            if (signIndex !== -1) {
              const pathWithQuery = url.substring(signIndex + signPath.length);
              const queryIndex = pathWithQuery.indexOf('?');
              const path =
                queryIndex !== -1 ? pathWithQuery.substring(0, queryIndex) : pathWithQuery;
              console.log('[api/pilgrims/documents] Extracted path (sign format):', path);
              return path;
            }

            // Try format: {bucket}/{path} (direct bucket name in path)
            const bucketPath = `${bucketName}/`;
            const bucketIndex = url.indexOf(bucketPath);
            if (bucketIndex !== -1) {
              const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
              const queryIndex = pathAfterBucket.indexOf('?');
              const path =
                queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
              console.log('[api/pilgrims/documents] Extracted path (bucket format):', path);
              // If path still starts with bucket name, remove it
              if (path.startsWith(bucketPath)) {
                const cleanedPath = path.substring(bucketPath.length);
                console.log(
                  '[api/pilgrims/documents] Cleaned path (removed duplicate bucket):',
                  cleanedPath,
                );
                return cleanedPath;
              }
              return path;
            }

            // If URL doesn't contain bucket name, assume it's already a relative path
            const queryIndex = url.indexOf('?');
            const path = queryIndex !== -1 ? url.substring(0, queryIndex) : url;
            console.log('[api/pilgrims/documents] Extracted path (relative format):', path);
            // Remove bucket prefix if present
            if (path.startsWith(bucketPath)) {
              const cleanedPath = path.substring(bucketPath.length);
              console.log(
                '[api/pilgrims/documents] Cleaned path (removed bucket prefix):',
                cleanedPath,
              );
              return cleanedPath;
            }
            return path;
          } catch (error) {
            console.error('[api/pilgrims/documents] Error extracting file path from URL:', error);
            return null;
          }
        };

        const docPath = extractFilePathFromUrl(document.document_url, 'pilgrim-documents');
        if (docPath) {
          console.log(
            '[api/pilgrims/documents] Attempting to delete document from storage with path:',
            docPath,
          );
          const { data: deleteResult, error: storageError } = await supabaseAdmin.storage
            .from('pilgrim-documents')
            .remove([docPath]);

          if (storageError) {
            console.error(
              '[api/pilgrims/documents] Error deleting document from storage:',
              storageError,
            );
            console.error(
              '[api/pilgrims/documents] Error details:',
              JSON.stringify(storageError, null, 2),
            );
            // Log but don't throw - continue with database deletion
          } else {
            console.log('[api/pilgrims/documents] Successfully deleted document from storage');
            console.log('[api/pilgrims/documents] Delete result:', deleteResult);
          }
        } else {
          console.warn(
            '[api/pilgrims/documents] Could not extract file path from URL:',
            document.document_url,
          );
        }
      } catch (storageError) {
        console.error('[api/pilgrims/documents] Error during storage cleanup:', storageError);
        // Log but don't throw - continue with database deletion
      }
    } else {
      console.log('[api/pilgrims/documents] No document_url found, skipping storage cleanup');
    }

    // Delete the database record
    const { error: deleteError } = await supabaseAdmin
      .from('pilgrim_documents')
      .delete()
      .eq('id', documentId);

    if (deleteError) {
      console.error('[api/pilgrims/documents] Error deleting document from database:', deleteError);
      return NextResponse.json(
        { error: `Database error: ${deleteError.message}` },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[api/pilgrims/documents] Unexpected error:', error);
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 },
    );
  }
}
