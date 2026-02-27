import { NextResponse } from 'next/server';

import { createClient } from '@supabase/supabase-js';

import { guideService } from '@/lib/database';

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

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'Guide ID is required' }, { status: 400 });
    }

    console.log('[api/guides] Deleting guide with ID:', id);

    // First, get the guide to find their auth_user_id, organisatie_id and photo URL for storage cleanup
    const { data: guide, error: fetchError } = await supabaseAdmin
      .from('guides')
      .select('id, auth_user_id, organisatie_id, profielfoto_url')
      .eq('id', id)
      .single();

    if (fetchError) {
      console.error('[api/guides] Error fetching guide:', fetchError);
      return NextResponse.json(
        { error: `Failed to find guide: ${fetchError.message}` },
        { status: 404 },
      );
    }

    if (!guide) {
      return NextResponse.json({ error: 'Guide not found' }, { status: 404 });
    }

    console.log('[api/guides] Found guide:', {
      id: guide.id,
      hasAuthUserId: !!guide.auth_user_id,
      hasPhoto: !!guide.profielfoto_url,
    });

    // Delete storage files BEFORE deleting the guide (server-side)
    // This ensures we can still access the related records
    if (guide.auth_user_id) {
      try {
        console.log('[api/guides] Deleting storage files for guide before deletion');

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
            console.error('[api/guides] Error extracting file path from URL:', error);
            return null;
          }
        };

        // 1. Delete profile photo
        if (guide.profielfoto_url) {
          const photoPath = extractFilePathFromUrl(guide.profielfoto_url, 'guide-photos');
          if (photoPath) {
            filePathsToDelete.push(photoPath);
            console.log('[api/guides] Will delete profile photo:', photoPath);
          }
        }

        // 2. Get and delete all documents
        const { data: documents, error: documentsError } = await supabaseAdmin
          .from('guide_documents')
          .select('document_url')
          .eq('guide_id', guide.id);

        if (!documentsError && documents) {
          for (const doc of documents) {
            if (doc.document_url) {
              const docPath = extractFilePathFromUrl(doc.document_url, 'guide-documents');
              if (docPath) {
                filePathsToDelete.push(docPath);
                console.log('[api/guides] Will delete document:', docPath);
              }
            }
          }
        }

        // Delete all files from storage
        if (filePathsToDelete.length > 0) {
          // Group files by bucket
          const guidePhotoPaths = filePathsToDelete.filter((path) =>
            path.startsWith('profile-photos/'),
          );
          const guideDocPaths = filePathsToDelete.filter((path) =>
            path.startsWith('guide-documents/'),
          );

          // Delete from guide-photos bucket
          if (guidePhotoPaths.length > 0) {
            const { error: photoDeleteError } = await supabaseAdmin.storage
              .from('guide-photos')
              .remove(guidePhotoPaths);

            if (photoDeleteError) {
              console.error('[api/guides] Error deleting guide photos:', photoDeleteError);
            } else {
              console.log(
                '[api/guides] Successfully deleted',
                guidePhotoPaths.length,
                'guide photo(s)',
              );
            }
          }

          // Delete from guide-documents bucket
          if (guideDocPaths.length > 0) {
            const { error: docDeleteError } = await supabaseAdmin.storage
              .from('guide-documents')
              .remove(guideDocPaths);

            if (docDeleteError) {
              console.error('[api/guides] Error deleting guide documents:', docDeleteError);
            } else {
              console.log(
                '[api/guides] Successfully deleted',
                guideDocPaths.length,
                'guide document(s)',
              );
            }
          }
        }

        console.log('[api/guides] Storage cleanup completed for guide');
      } catch (storageError) {
        console.error('[api/guides] Error during storage cleanup for guide:', storageError);
        // Log but don't fail - we still want to delete the guide
        console.warn(
          '[api/guides] Warning: Storage cleanup failed, but continuing with guide deletion',
        );
      }
    }

    // Now delete the guide (server-side with admin client)
    console.log('[api/guides] Deleting guide record from database');
    const { error: deleteError } = await supabaseAdmin.from('guides').delete().eq('id', id);

    if (deleteError) {
      console.error('[api/guides] Error deleting guide:', deleteError);
      return NextResponse.json(
        {
          error: 'Failed to delete guide',
          details: deleteError.message,
        },
        { status: 500 },
      );
    }

    // Update or delete the corresponding user record from public.users
    // Note: Check if user has multiple roles - if so, only remove 'guide' role
    if (guide.auth_user_id) {
      console.log('[api/guides] Checking user record for role update/deletion');

      // First get the full user record to check all roles
      const { data: user, error: userFetchError } = await supabaseAdmin
        .from('users')
        .select('id, email, auth_user_id, role, organisatie_id')
        .eq('auth_user_id', guide.auth_user_id)
        .eq('organisatie_id', guide.organisatie_id)
        .maybeSingle();

      if (userFetchError) {
        console.error('[api/guides] Error fetching user record:', userFetchError);
        // Don't fail - guide is already deleted
        console.warn('[api/guides] Warning: Guide deleted but could not fetch user record');
      } else if (user) {
        // Check if user has multiple roles
        const currentRoles = Array.isArray(user.role) ? user.role : [user.role];
        const hasMultipleRoles = currentRoles.length > 1;

        if (hasMultipleRoles) {
          // User has multiple roles, remove only 'guide' role
          const updatedRoles = currentRoles.filter((role) => role !== 'guide');

          console.log(
            `[api/guides] User has multiple roles, removing 'guide' role. Remaining roles:`,
            updatedRoles,
          );

          const { error: updateError } = await supabaseAdmin
            .from('users')
            .update({
              role: updatedRoles,
              updated_at: new Date().toISOString(),
            })
            .eq('id', user.id);

          if (updateError) {
            console.error('[api/guides] Error updating user roles:', updateError);
            // Don't fail - guide is already deleted
            console.warn('[api/guides] Warning: Guide deleted but user roles could not be updated');
          } else {
            console.log('[api/guides] Guide role removed successfully, user still has other roles');
          }
        } else {
          // User only has 'guide' role, delete the entire user record
          console.log(`[api/guides] User only has 'guide' role, deleting entire user record`);

          const { error: deleteUserError } = await supabaseAdmin
            .from('users')
            .delete()
            .eq('id', user.id);

          if (deleteUserError) {
            console.error('[api/guides] Error deleting user from public.users:', deleteUserError);
            // Don't fail - guide is already deleted
            console.warn(
              '[api/guides] Warning: Guide deleted but user record could not be deleted',
            );
          } else {
            console.log('[api/guides] User record deleted from public.users');
          }
        }
      } else {
        console.log(
          '[api/guides] No user record found for this guide (may have been deleted already)',
        );
      }
    }

    // Note: auth.users cleanup is now handled automatically by database trigger
    // When public.users is deleted above, the trigger cleanup_specific_orphan_auth_user()
    // will check if this auth_user_id is still used in other organizations,
    // and only delete auth.users if it's orphaned
    console.log(
      '[api/guides] Guide and user deleted. Auth user cleanup will be handled automatically by database trigger.',
    );

    return NextResponse.json({
      success: true,
      message: 'Guide deleted successfully',
    });
  } catch (error) {
    console.error('[api/guides] Unexpected error:', error);
    console.error(
      '[api/guides] Error stack:',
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
