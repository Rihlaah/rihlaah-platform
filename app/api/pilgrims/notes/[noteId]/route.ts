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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ noteId: string }> }) {
  try {
    const { noteId } = await params;
    const body = await req.json();

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    console.log('[api/pilgrims/notes] Updating note:', noteId);

    // First, get the current note to find removed attachments
    const { data: currentNote, error: fetchError } = await supabaseAdmin
      .from('pilgrim_notes')
      .select('attachment_url, attachment_urls')
      .eq('id', noteId)
      .single();

    if (fetchError) {
      console.error('[api/pilgrims/notes] Error fetching current note:', fetchError);
      return NextResponse.json(
        { error: `Failed to find note: ${fetchError.message}` },
        { status: 404 },
      );
    }

    // Delete removed attachments from storage
    if (body.attachment_urls !== undefined && currentNote) {
      try {
        // Get current attachment URLs (support both old single attachment_url and new attachment_urls array)
        const currentUrls = Array.isArray(currentNote.attachment_urls)
          ? currentNote.attachment_urls
          : currentNote.attachment_url
            ? [currentNote.attachment_url]
            : [];

        // Get new attachment URLs
        const newUrls = Array.isArray(body.attachment_urls) ? body.attachment_urls : [];

        // Find URLs that were removed
        const removedUrls = currentUrls.filter((url) => !newUrls.includes(url));

        if (removedUrls.length > 0) {
          // Helper function to extract file path from URL
          const extractFilePathFromUrl = (url: string, bucketName: string): string | null => {
            if (!url) {return null;}
            try {
              const publicPath = `/public/${bucketName}/`;
              const publicIndex = url.indexOf(publicPath);
              if (publicIndex !== -1) {
                return url.substring(publicIndex + publicPath.length);
              }
              const bucketPath = `${bucketName}/`;
              const bucketIndex = url.indexOf(bucketPath);
              if (bucketIndex !== -1) {
                const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
                const queryIndex = pathAfterBucket.indexOf('?');
                return queryIndex !== -1
                  ? pathAfterBucket.substring(0, queryIndex)
                  : pathAfterBucket;
              }
              const queryIndex = url.indexOf('?');
              return queryIndex !== -1 ? url.substring(0, queryIndex) : url;
            } catch (error) {
              console.error('[api/pilgrims/notes] Error extracting file path from URL:', error);
              return null;
            }
          };

          const filePathsToDelete: string[] = [];
          for (const url of removedUrls) {
            if (typeof url === 'string' && url) {
              const filePath = extractFilePathFromUrl(url, 'note-attachments');
              if (filePath) {
                filePathsToDelete.push(filePath);
                console.log(
                  '[api/pilgrims/notes] Will delete note attachment from storage:',
                  filePath,
                );
              }
            }
          }

          if (filePathsToDelete.length > 0) {
            console.log(
              '[api/pilgrims/notes] Deleting',
              filePathsToDelete.length,
              'note attachment(s) from storage',
            );
            const { error: storageError } = await supabaseAdmin.storage
              .from('note-attachments')
              .remove(filePathsToDelete);

            if (storageError) {
              console.error(
                '[api/pilgrims/notes] Error deleting note attachments from storage:',
                storageError,
              );
              // Log but don't throw - continue with note update
            } else {
              console.log(
                '[api/pilgrims/notes] Successfully deleted note attachments from storage',
              );
            }
          }
        }
      } catch (storageError) {
        console.error(
          '[api/pilgrims/notes] Error during storage cleanup for note attachments:',
          storageError,
        );
        // Log but don't throw - continue with note update
      }
    }

    // Update the note in the database
    // First update without select to avoid issues with joins
    // Ensure attachment_urls is properly formatted for JSONB
    const updateData: any = { ...body };
    if (updateData.attachment_urls !== undefined) {
      // Convert array to JSONB format if needed
      if (Array.isArray(updateData.attachment_urls)) {
        updateData.attachment_urls = updateData.attachment_urls;
      } else if (updateData.attachment_urls === null) {
        updateData.attachment_urls = [];
      }
    }

    const { error: updateError } = await supabaseAdmin
      .from('pilgrim_notes')
      .update(updateData)
      .eq('id', noteId);

    if (updateError) {
      console.error('[api/pilgrims/notes] Error updating note:', updateError);
      return NextResponse.json(
        { error: `Database error: ${updateError.message}` },
        { status: 500 },
      );
    }

    // Then fetch the updated note with join using admin client
    const { data: updatedNote, error: selectNoteError } = await supabaseAdmin
      .from('pilgrim_notes')
      .select(
        `
        *,
        user:users(
          voornaam,
          achternaam
        )
      `,
      )
      .eq('id', noteId)
      .single();

    if (selectNoteError) {
      console.error('[api/pilgrims/notes] Error fetching updated note:', selectNoteError);
      return NextResponse.json(
        { error: `Database error: ${selectNoteError.message}` },
        { status: 500 },
      );
    }

    // Handle user data - it might be an array or object
    let userName = 'Onbekende gebruiker';
    if (updatedNote && (updatedNote as any).user) {
      const user = Array.isArray((updatedNote as any).user)
        ? (updatedNote as any).user[0]
        : (updatedNote as any).user;
      if (user && user.voornaam && user.achternaam) {
        userName = `${user.voornaam} ${user.achternaam}`;
      }
    }

    return NextResponse.json({
      ...updatedNote,
      attachment_urls: Array.isArray((updatedNote as any).attachment_urls)
        ? (updatedNote as any).attachment_urls
        : (updatedNote as any).attachment_url
          ? [(updatedNote as any).attachment_url]
          : [],
      user_name: userName,
    });
  } catch (error: any) {
    console.error('[api/pilgrims/notes] Unexpected error:', error);
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ noteId: string }> },
) {
  try {
    const { noteId } = await params;

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    console.log('[api/pilgrims/notes] Deleting note with ID:', noteId);

    // First, get the note to find attachment URLs for storage cleanup
    const { data: note, error: fetchError } = await supabaseAdmin
      .from('pilgrim_notes')
      .select('attachment_url, attachment_urls')
      .eq('id', noteId)
      .single();

    if (fetchError) {
      console.error('[api/pilgrims/notes] Error fetching note:', fetchError);
      return NextResponse.json(
        { error: `Failed to find note: ${fetchError.message}` },
        { status: 404 },
      );
    }

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Delete all attachments from storage
    const attachmentUrls = Array.isArray(note.attachment_urls)
      ? note.attachment_urls
      : note.attachment_url
        ? [note.attachment_url]
        : [];

    if (attachmentUrls.length > 0) {
      try {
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
              return queryIndex !== -1 ? extracted.substring(0, queryIndex) : extracted;
            }

            // Try format: /sign/{bucket}/{path}
            const signPath = `/sign/${bucketName}/`;
            const signIndex = url.indexOf(signPath);
            if (signIndex !== -1) {
              const pathWithQuery = url.substring(signIndex + signPath.length);
              const queryIndex = pathWithQuery.indexOf('?');
              return queryIndex !== -1 ? pathWithQuery.substring(0, queryIndex) : pathWithQuery;
            }

            // Try format: {bucket}/{path} (direct bucket name in path)
            const bucketPath = `${bucketName}/`;
            const bucketIndex = url.indexOf(bucketPath);
            if (bucketIndex !== -1) {
              const pathAfterBucket = url.substring(bucketIndex + bucketPath.length);
              const queryIndex = pathAfterBucket.indexOf('?');
              const path =
                queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
              // If path still starts with bucket name, remove it
              if (path.startsWith(bucketPath)) {
                return path.substring(bucketPath.length);
              }
              return path;
            }

            // If URL doesn't contain bucket name, assume it's already a relative path
            const queryIndex = url.indexOf('?');
            const path = queryIndex !== -1 ? url.substring(0, queryIndex) : url;
            // Remove bucket prefix if present
            if (path.startsWith(bucketPath)) {
              return path.substring(bucketPath.length);
            }
            return path;
          } catch (error) {
            console.error('[api/pilgrims/notes] Error extracting file path from URL:', error);
            return null;
          }
        };

        const filePathsToDelete: string[] = [];
        for (const url of attachmentUrls) {
          if (typeof url === 'string' && url) {
            const filePath = extractFilePathFromUrl(url, 'note-attachments');
            if (filePath) {
              filePathsToDelete.push(filePath);
              console.log(
                '[api/pilgrims/notes] Will delete note attachment from storage:',
                filePath,
              );
            }
          }
        }

        if (filePathsToDelete.length > 0) {
          console.log(
            '[api/pilgrims/notes] Deleting',
            filePathsToDelete.length,
            'note attachment(s) from storage',
          );
          const { data: deleteResult, error: storageError } = await supabaseAdmin.storage
            .from('note-attachments')
            .remove(filePathsToDelete);

          if (storageError) {
            console.error(
              '[api/pilgrims/notes] Error deleting note attachments from storage:',
              storageError,
            );
            console.error(
              '[api/pilgrims/notes] Error details:',
              JSON.stringify(storageError, null, 2),
            );
            // Log but don't throw - continue with database deletion
          } else {
            console.log('[api/pilgrims/notes] Successfully deleted note attachments from storage');
            console.log('[api/pilgrims/notes] Delete result:', deleteResult);
          }
        }
      } catch (storageError) {
        console.error(
          '[api/pilgrims/notes] Error during storage cleanup for note attachments:',
          storageError,
        );
        // Log but don't throw - continue with database deletion
      }
    } else {
      console.log('[api/pilgrims/notes] No attachments found, skipping storage cleanup');
    }

    // Delete the database record
    const { error: deleteError } = await supabaseAdmin
      .from('pilgrim_notes')
      .delete()
      .eq('id', noteId);

    if (deleteError) {
      console.error('[api/pilgrims/notes] Error deleting note from database:', deleteError);
      return NextResponse.json(
        { error: `Database error: ${deleteError.message}` },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[api/pilgrims/notes] Unexpected error:', error);
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 },
    );
  }
}
