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

// Helper function to extract file path from URL
function extractFilePathFromUrl(url: string, bucketName: string): string | null {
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
      const path = queryIndex !== -1 ? pathAfterBucket.substring(0, queryIndex) : pathAfterBucket;
      if (path.startsWith(bucketPath)) {
        return path.substring(bucketPath.length);
      }
      return path;
    }

    // If URL doesn't contain bucket name, assume it's already a relative path
    const queryIndex = url.indexOf('?');
    const path = queryIndex !== -1 ? url.substring(0, queryIndex) : url;
    if (path.startsWith(bucketPath)) {
      return path.substring(bucketPath.length);
    }
    return path;
  } catch (error) {
    console.error('[api/booking-notes] Error extracting file path from URL:', error);
    return null;
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string; noteId: string }> },
) {
  try {
    const { bookingId, noteId } = await params;
    const body = await req.json();

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    // Get authenticated user
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.replace('Bearer ', '');
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's organisation
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('id, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Get current note to find removed attachments
    const { data: currentNote, error: fetchError } = await supabaseAdmin
      .from('booking_notes')
      .select('attachments, booking_id')
      .eq('id', noteId)
      .single();

    if (fetchError) {
      console.error('[api/booking-notes] Error fetching current note:', fetchError);
      return NextResponse.json(
        { error: `Failed to find note: ${fetchError.message}` },
        { status: 404 },
      );
    }

    // Verify booking belongs to user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', currentNote.booking_id)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 404 });
    }

    // Delete removed attachments from storage
    if (currentNote.attachments && Array.isArray(currentNote.attachments)) {
      const currentUrls = currentNote.attachments as string[];
      const newUrls = Array.isArray(body.attachments) ? body.attachments : [];
      const removedUrls = currentUrls.filter((url) => !newUrls.includes(url));

      if (removedUrls.length > 0) {
        try {
          const filePathsToDelete: string[] = [];
          for (const url of removedUrls) {
            if (typeof url === 'string' && url) {
              const filePath = extractFilePathFromUrl(url, 'note-attachments');
              if (filePath) {
                filePathsToDelete.push(filePath);
                console.log(
                  '[api/booking-notes] Will delete note attachment from storage:',
                  filePath,
                );
              }
            }
          }

          if (filePathsToDelete.length > 0) {
            console.log(
              '[api/booking-notes] Deleting',
              filePathsToDelete.length,
              'note attachment(s) from storage',
            );
            const { error: storageError } = await supabaseAdmin.storage
              .from('note-attachments')
              .remove(filePathsToDelete);

            if (storageError) {
              console.error(
                '[api/booking-notes] Error deleting note attachments from storage:',
                storageError,
              );
            } else {
              console.log('[api/booking-notes] Successfully deleted note attachments from storage');
            }
          }
        } catch (storageError) {
          console.error(
            '[api/booking-notes] Error during storage cleanup for note attachments:',
            storageError,
          );
        }
      }
    }

    // Update the note in the database
    const updateData: any = {
      note_text: body.note_text,
      attachments: Array.isArray(body.attachments) ? body.attachments : [],
      updated_at: new Date().toISOString(),
    };

    const { error: updateError } = await supabaseAdmin
      .from('booking_notes')
      .update(updateData)
      .eq('id', noteId);

    if (updateError) {
      console.error('[api/booking-notes] Error updating note:', updateError);
      return NextResponse.json(
        { error: `Failed to update note: ${updateError.message}` },
        { status: 500 },
      );
    }

    // Fetch updated note with user info
    const { data: updatedNote, error: selectError } = await supabaseAdmin
      .from('booking_notes')
      .select(
        `
        *,
        user:users!booking_notes_user_id_fkey(
          voornaam,
          achternaam
        )
      `,
      )
      .eq('id', noteId)
      .single();

    if (selectError) {
      console.error('[api/booking-notes] Error fetching updated note:', selectError);
      return NextResponse.json(
        { error: `Failed to fetch updated note: ${selectError.message}` },
        { status: 500 },
      );
    }

    const userData = Array.isArray(updatedNote.user) ? updatedNote.user[0] : updatedNote.user;
    const authorName = userData
      ? `${userData.voornaam || ''} ${userData.achternaam || ''}`.trim()
      : 'Onbekende gebruiker';

    return NextResponse.json({
      ...updatedNote,
      author_name: authorName,
      author_id: dbUser.id,
    });
  } catch (error: any) {
    console.error('[api/booking-notes] Unexpected error:', error);
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ bookingId: string; noteId: string }> },
) {
  try {
    const { noteId } = await params;

    if (!noteId) {
      return NextResponse.json({ error: 'Note ID is required' }, { status: 400 });
    }

    // Get authenticated user
    const authHeader = req.headers.get('authorization');
    if (!authHeader) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const token = authHeader.replace('Bearer ', '');
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Get user's organisation
    const { data: dbUser, error: dbError } = await supabaseAdmin
      .from('users')
      .select('id, organisatie_id')
      .eq('auth_user_id', user.id)
      .single();

    if (dbError || !dbUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Get note to find attachment URLs and verify access
    const { data: note, error: fetchError } = await supabaseAdmin
      .from('booking_notes')
      .select('attachments, booking_id')
      .eq('id', noteId)
      .single();

    if (fetchError) {
      console.error('[api/booking-notes] Error fetching note:', fetchError);
      return NextResponse.json(
        { error: `Failed to find note: ${fetchError.message}` },
        { status: 404 },
      );
    }

    if (!note) {
      return NextResponse.json({ error: 'Note not found' }, { status: 404 });
    }

    // Verify booking belongs to user's organisation
    const { data: booking, error: bookingError } = await supabaseAdmin
      .from('bookings')
      .select('id, organisation_id')
      .eq('id', note.booking_id)
      .eq('organisation_id', dbUser.organisatie_id)
      .single();

    if (bookingError || !booking) {
      return NextResponse.json({ error: 'Booking not found or access denied' }, { status: 404 });
    }

    // Delete all attachments from storage
    const attachmentUrls = Array.isArray(note.attachments) ? note.attachments : [];

    if (attachmentUrls.length > 0) {
      try {
        const filePathsToDelete: string[] = [];
        for (const url of attachmentUrls) {
          if (typeof url === 'string' && url) {
            const filePath = extractFilePathFromUrl(url, 'note-attachments');
            if (filePath) {
              filePathsToDelete.push(filePath);
              console.log(
                '[api/booking-notes] Will delete note attachment from storage:',
                filePath,
              );
            }
          }
        }

        if (filePathsToDelete.length > 0) {
          console.log(
            '[api/booking-notes] Deleting',
            filePathsToDelete.length,
            'note attachment(s) from storage',
          );
          const { error: storageError } = await supabaseAdmin.storage
            .from('note-attachments')
            .remove(filePathsToDelete);

          if (storageError) {
            console.error(
              '[api/booking-notes] Error deleting note attachments from storage:',
              storageError,
            );
          } else {
            console.log('[api/booking-notes] Successfully deleted note attachments from storage');
          }
        }
      } catch (storageError) {
        console.error(
          '[api/booking-notes] Error during storage cleanup for note attachments:',
          storageError,
        );
      }
    }

    // Delete the database record
    const { error: deleteError } = await supabaseAdmin
      .from('booking_notes')
      .delete()
      .eq('id', noteId);

    if (deleteError) {
      console.error('[api/booking-notes] Error deleting note from database:', deleteError);
      return NextResponse.json(
        { error: `Database error: ${deleteError.message}` },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('[api/booking-notes] Unexpected error:', error);
    return NextResponse.json(
      { error: error.message || 'An unexpected error occurred' },
      { status: 500 },
    );
  }
}
