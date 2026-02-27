import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { pilgrimService } from '@/lib/database';

import type { NextRequest} from 'next/server';

// Create admin client for server-side operations
const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  },
);

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();

    // Remove email from body if present - email cannot be changed for pilgrims
    const { email, ...updateData } = body;

    if (email !== undefined) {
      console.warn('Email update attempted for pilgrim - ignoring email field');
    }

    // Update pilgrims table (email field is excluded)
    const updatedPilgrim = await pilgrimService.update(id, updateData);

    return NextResponse.json({ pilgrim: updatedPilgrim });
  } catch (error) {
    console.error('Error updating pilgrim:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Pilgrim ID is required' }, { status: 400 });
    }

    console.log('[api/pilgrims] Deleting pilgrim with ID:', id);

    // First, get the pilgrim to find their auth_user_id, organisatie_id and photo URL for storage cleanup
    const { data: pilgrim, error: fetchError } = await supabaseAdmin
      .from('pilgrims')
      .select('id, auth_user_id, organisatie_id, profielfoto_url')
      .eq('id', id)
      .single();

    if (fetchError) {
      console.error('[api/pilgrims] Error fetching pilgrim:', fetchError);
      return NextResponse.json(
        { error: `Failed to find pilgrim: ${fetchError.message}` },
        { status: 404 },
      );
    }

    if (!pilgrim) {
      return NextResponse.json({ error: 'Pilgrim not found' }, { status: 404 });
    }

    console.log('[api/pilgrims] Found pilgrim:', {
      id: pilgrim.id,
      hasAuthUserId: !!pilgrim.auth_user_id,
      hasPhoto: !!pilgrim.profielfoto_url,
    });

    // Delete storage files BEFORE deleting the pilgrim (server-side)
    // This ensures we can still access the related records
    if (pilgrim.auth_user_id) {
      try {
        console.log('[api/pilgrims] Deleting storage files for pilgrim before deletion');

        const filePathsToDelete: string[] = [];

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
              return queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
            }
            const queryIndex = url.indexOf('?');
            return queryIndex !== -1 ? url.substring(0, queryIndex) : url;
          } catch (error) {
            console.error('[api/pilgrims] Error extracting file path from URL:', error);
            return null;
          }
        };

        // 1. Delete profile photo
        if (pilgrim.profielfoto_url) {
          const photoPath = extractFilePathFromUrl(pilgrim.profielfoto_url, 'pilgrim-photos');
          if (photoPath) {
            filePathsToDelete.push(photoPath);
            console.log('[api/pilgrims] Will delete profile photo:', photoPath);
          }
        }

        // 2. Get and delete all documents
        const { data: documents, error: documentsError } = await supabaseAdmin
          .from('pilgrim_documents')
          .select('document_url')
          .eq('pilgrim_id', pilgrim.id);

        if (!documentsError && documents) {
          for (const doc of documents) {
            if (doc.document_url) {
              const docPath = extractFilePathFromUrl(doc.document_url, 'pilgrim-documents');
              if (docPath) {
                filePathsToDelete.push(docPath);
                console.log('[api/pilgrims] Will delete document:', docPath);
              }
            }
          }
        }

        // 3. Get and delete all note attachments
        const { data: notes, error: notesError } = await supabaseAdmin
          .from('pilgrim_notes')
          .select('attachment_urls')
          .eq('pilgrim_id', pilgrim.id);

        if (!notesError && notes) {
          for (const note of notes) {
            if (note.attachment_urls && Array.isArray(note.attachment_urls)) {
              for (const attachmentUrl of note.attachment_urls) {
                if (typeof attachmentUrl === 'string' && attachmentUrl) {
                  const attachmentPath = extractFilePathFromUrl(attachmentUrl, 'note-attachments');
                  if (attachmentPath) {
                    filePathsToDelete.push(attachmentPath);
                    console.log('[api/pilgrims] Will delete note attachment:', attachmentPath);
                  }
                }
              }
            }
          }
        }

        // Delete all files from storage
        if (filePathsToDelete.length > 0) {
          // Group files by bucket
          const pilgrimPhotoPaths = filePathsToDelete.filter((path) =>
            path.startsWith('profile-photos/'),
          );
          const pilgrimDocPaths = filePathsToDelete.filter((path) =>
            path.startsWith('pilgrim-documents/'),
          );
          const noteAttachmentPaths = filePathsToDelete.filter(
            (path) => !path.startsWith('profile-photos/') && !path.startsWith('pilgrim-documents/'),
          );

          // Delete from pilgrim-photos bucket
          if (pilgrimPhotoPaths.length > 0) {
            const { error: photoDeleteError } = await supabaseAdmin.storage
              .from('pilgrim-photos')
              .remove(pilgrimPhotoPaths);

            if (photoDeleteError) {
              console.error('[api/pilgrims] Error deleting pilgrim photos:', photoDeleteError);
            } else {
              console.log(
                '[api/pilgrims] Successfully deleted',
                pilgrimPhotoPaths.length,
                'pilgrim photo(s)',
              );
            }
          }

          // Delete from pilgrim-documents bucket
          if (pilgrimDocPaths.length > 0) {
            const { error: docDeleteError } = await supabaseAdmin.storage
              .from('pilgrim-documents')
              .remove(pilgrimDocPaths);

            if (docDeleteError) {
              console.error('[api/pilgrims] Error deleting pilgrim documents:', docDeleteError);
            } else {
              console.log(
                '[api/pilgrims] Successfully deleted',
                pilgrimDocPaths.length,
                'pilgrim document(s)',
              );
            }
          }

          // Delete from note-attachments bucket
          if (noteAttachmentPaths.length > 0) {
            const { error: attachmentDeleteError } = await supabaseAdmin.storage
              .from('note-attachments')
              .remove(noteAttachmentPaths);

            if (attachmentDeleteError) {
              console.error(
                '[api/pilgrims] Error deleting note attachments:',
                attachmentDeleteError,
              );
            } else {
              console.log(
                '[api/pilgrims] Successfully deleted',
                noteAttachmentPaths.length,
                'note attachment(s)',
              );
            }
          }
        }

        console.log('[api/pilgrims] Storage cleanup completed for pilgrim');
      } catch (storageError) {
        console.error('[api/pilgrims] Error during storage cleanup for pilgrim:', storageError);
        // Log but don't fail - we still want to delete the pilgrim
        console.warn(
          '[api/pilgrims] Warning: Storage cleanup failed, but continuing with pilgrim deletion',
        );
      }
    }

    // Now delete the pilgrim (server-side with admin client)
    // Remove pilgrim from all room assignments before deleting
    try {
      console.log('[api/pilgrims] Removing pilgrim from all room assignments');
      const { data: assignments, error: assignmentsError } = await supabaseAdmin
        .from('room_assignments')
        .select('id')
        .eq('pilgrim_id', id);

      if (!assignmentsError && assignments && assignments.length > 0) {
        const assignmentIds = assignments.map((a) => a.id);
        const { error: deleteAssignmentsError } = await supabaseAdmin
          .from('room_assignments')
          .delete()
          .in('id', assignmentIds);

        if (deleteAssignmentsError) {
          console.error('[api/pilgrims] Error removing room assignments:', deleteAssignmentsError);
        } else {
          console.log(
            '[api/pilgrims] Removed pilgrim from',
            assignments.length,
            'room assignment(s)',
          );
        }
      }
    } catch (roomError) {
      console.error('[api/pilgrims] Error removing pilgrim from room assignments:', roomError);
      // Continue with deletion even if room assignment removal fails
    }

    // Delete the pilgrim record
    console.log('[api/pilgrims] Deleting pilgrim record from database');
    const { error: deleteError } = await supabaseAdmin.from('pilgrims').delete().eq('id', id);

    if (deleteError) {
      console.error('[api/pilgrims] Error deleting pilgrim:', deleteError);
      return NextResponse.json(
        {
          error: 'Failed to delete pilgrim',
          details: deleteError.message,
        },
        { status: 500 },
      );
    }

    // Delete the corresponding user record from public.users
    // Note: There is no FK cascade between pilgrims and users, so we must delete explicitly
    if (pilgrim.auth_user_id) {
      console.log('[api/pilgrims] Deleting user record from public.users');
      const { error: deleteUserError } = await supabaseAdmin
        .from('users')
        .delete()
        .eq('auth_user_id', pilgrim.auth_user_id)
        .eq('organisatie_id', pilgrim.organisatie_id); // Important: only delete for this specific organisation

      if (deleteUserError) {
        console.error('[api/pilgrims] Error deleting user from public.users:', deleteUserError);
        // Don't fail - pilgrim is already deleted
        console.warn(
          '[api/pilgrims] Warning: Pilgrim deleted but user record could not be deleted',
        );
      } else {
        console.log('[api/pilgrims] User record deleted from public.users');
      }
    }

    // Note: auth.users cleanup is now handled automatically by database trigger
    // When public.users is deleted above, the trigger cleanup_specific_orphan_auth_user()
    // will check if this auth_user_id is still used in other organizations,
    // and only delete auth.users if it's orphaned
    console.log(
      '[api/pilgrims] Pilgrim and user deleted. Auth user cleanup will be handled automatically by database trigger.',
    );

    return NextResponse.json({
      success: true,
      message: 'Pilgrim deleted successfully',
    });
  } catch (error) {
    console.error('[api/pilgrims] Unexpected error:', error);
    console.error(
      '[api/pilgrims] Error stack:',
      error instanceof Error ? error.stack : 'No stack trace',
    );

    // Return more detailed error information for debugging
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    const errorStack = error instanceof Error ? error.stack : undefined;

    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: errorMessage,
        stack: process.env.NODE_ENV === 'development' ? errorStack : undefined,
      },
      { status: 500 },
    );
  }
}
