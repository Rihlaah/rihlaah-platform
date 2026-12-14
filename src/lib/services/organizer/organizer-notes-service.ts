import { EDIT_CONFLICT_MESSAGE } from '@/lib/services/trip/trip-refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { authenticateOrganizer } from './organizer-auth';
import {
  OrganizerConflictError,
  OrganizerDatabaseError,
  OrganizerNotFoundError,
  OrganizerValidationError,
} from './organizer-service-errors';

// -----------------------------------------------------------
// Types
// -----------------------------------------------------------

interface CreateNoteInput {
  bookingId: string;
  authHeader: string | null;
  organizationId?: string | null;
  noteText: string;
  attachments: string[];
}

interface UpdateNoteInput {
  bookingId: string;
  noteId: string;
  authHeader: string | null;
  organizationId?: string | null;
  noteText: string;
  attachments: string[];
  /** The note's `updated_at` as the editing client loaded it; a changed row is refused. */
  expectedUpdatedAt?: string | null;
}

interface DeleteNoteInput {
  noteId: string;
  authHeader: string | null;
  organizationId?: string | null;
}

interface NoteWithAuthor {
  [key: string]: unknown;
  author_name: string;
  /** The stored author: null for a note an admin wrote through an org grant. */
  author_id: string | null;
}

// -----------------------------------------------------------
// Booking verification
// -----------------------------------------------------------

async function verifyBookingBelongsToOrg(params: {
  bookingId: string;
  organizationId: string;
}): Promise<void> {
  const { data, error } = await getSupabaseAdmin()
    .from('bookings')
    .select('id, organization_id')
    .eq('id', params.bookingId)
    .eq('organization_id', params.organizationId)
    .single();

  if (error || !data) {
    throw new OrganizerNotFoundError('Booking not found or access denied');
  }
}

// -----------------------------------------------------------
// File path extraction for storage cleanup
// -----------------------------------------------------------

function extractFilePathFromUrl(url: string, bucketName: string): string | null {
  if (!url) {
    return null;
  }

  try {
    return (
      tryExtractFromPublicPath(url, bucketName) ??
      tryExtractFromSignPath(url, bucketName) ??
      tryExtractFromBucketPath(url, bucketName) ??
      stripQueryString(url)
    );
  } catch {
    return null;
  }
}

function tryExtractFromPublicPath(url: string, bucketName: string): string | null {
  const publicPath = `/public/${bucketName}/`;
  const idx = url.indexOf(publicPath);
  if (idx === -1) {
    return null;
  }
  return stripQueryString(url.substring(idx + publicPath.length));
}

function tryExtractFromSignPath(url: string, bucketName: string): string | null {
  const signPath = `/sign/${bucketName}/`;
  const idx = url.indexOf(signPath);
  if (idx === -1) {
    return null;
  }
  return stripQueryString(url.substring(idx + signPath.length));
}

function tryExtractFromBucketPath(url: string, bucketName: string): string | null {
  const bucketPath = `${bucketName}/`;
  const idx = url.indexOf(bucketPath);
  if (idx === -1) {
    return null;
  }

  let path = stripQueryString(url.substring(idx + bucketPath.length));
  if (path.startsWith(bucketPath)) {
    path = path.substring(bucketPath.length);
  }
  return path;
}

function stripQueryString(value: string): string {
  const idx = value.indexOf('?');
  return idx !== -1 ? value.substring(0, idx) : value;
}

// -----------------------------------------------------------
// Storage cleanup
// -----------------------------------------------------------

function collectFilePathsToDelete(urls: string[]): string[] {
  const paths: string[] = [];
  for (const url of urls) {
    if (typeof url !== 'string' || !url) {
      continue;
    }
    const filePath = extractFilePathFromUrl(url, 'note-attachments');
    if (filePath) {
      paths.push(filePath);
    }
  }
  return paths;
}

async function deleteAttachmentsFromStorage(filePaths: string[]): Promise<void> {
  if (filePaths.length === 0) {
    return;
  }

  await getSupabaseAdmin().storage.from('note-attachments').remove(filePaths);
}

function findRemovedUrls(currentUrls: string[], newUrls: string[]): string[] {
  return currentUrls.filter((url) => !newUrls.includes(url));
}

// -----------------------------------------------------------
// Note data helpers
// -----------------------------------------------------------

async function fetchNoteWithBookingId(noteId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_notes')
    .select('attachments, booking_id')
    .eq('id', noteId)
    .single();

  if (error || !data) {
    throw new OrganizerNotFoundError('Note not found');
  }
  return data;
}

// A null author means the note was written by a Rihlaah admin acting as
// organizer -- no automated process writes notes, so a null user_id always
// means that. A missing join on a non-null user_id stays "Onbekende
// gebruiker" instead.
function extractAuthorName(noteUser: unknown, userId: string | null): string {
  if (userId === null) {
    return 'Administrator';
  }

  const userData = Array.isArray(noteUser)
    ? (noteUser as Array<{ first_name?: string; last_name?: string }>)[0]
    : (noteUser as { first_name?: string; last_name?: string } | null);

  if (!userData) {
    return 'Onbekende gebruiker';
  }
  return `${userData.first_name || ''} ${userData.last_name || ''}`.trim() || 'Onbekende gebruiker';
}

async function fetchNoteWithUser(noteId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_notes')
    .select(
      `
      *,
      user:users!booking_notes_user_id_fkey(first_name, last_name)
    `,
    )
    .eq('id', noteId)
    .single();

  if (error || !data) {
    throw new OrganizerDatabaseError('Failed to fetch updated note');
  }
  return data;
}

// -----------------------------------------------------------
// Main service functions
// -----------------------------------------------------------

export async function createNote(input: CreateNoteInput): Promise<NoteWithAuthor> {
  if (!input.bookingId) {
    throw new OrganizerValidationError('Booking ID is required');
  }

  const { actorId, organizationId } = await authenticateOrganizer(
    input.authHeader,
    input.organizationId,
  );

  await verifyBookingBelongsToOrg({
    bookingId: input.bookingId,
    organizationId,
  });

  const { data, error } = await getSupabaseAdmin()
    .from('booking_notes')
    .insert({
      booking_id: input.bookingId,
      user_id: actorId,
      note_text: input.noteText,
      attachments: input.attachments,
    })
    .select(
      `
      *,
      user:users!booking_notes_user_id_fkey(first_name, last_name)
    `,
    )
    .single();

  if (error || !data) {
    throw new OrganizerDatabaseError('Failed to create note');
  }

  return {
    ...data,
    author_name: extractAuthorName(data.user, data.user_id),
    author_id: actorId,
  };
}

export async function updateNote(input: UpdateNoteInput): Promise<NoteWithAuthor> {
  if (!input.noteId) {
    throw new OrganizerValidationError('Note ID is required');
  }

  const { actorId, organizationId } = await authenticateOrganizer(
    input.authHeader,
    input.organizationId,
  );

  const currentNote = await fetchNoteWithBookingId(input.noteId);

  await verifyBookingBelongsToOrg({
    bookingId: currentNote.booking_id,
    organizationId,
  });

  await writeNoteUpdate(input);
  await cleanupRemovedAttachments((currentNote.attachments as string[]) || [], input.attachments);

  const updated = await fetchNoteWithUser(input.noteId);

  return {
    ...updated,
    author_name: extractAuthorName(updated.user, updated.user_id),
    author_id: actorId,
  };
}

/** Writes the edit; with `expectedUpdatedAt` it is a compare-and-set that refuses a note changed in between. */
async function writeNoteUpdate(input: UpdateNoteInput): Promise<void> {
  const query = getSupabaseAdmin()
    .from('booking_notes')
    .update({
      note_text: input.noteText,
      attachments: input.attachments,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.noteId);

  if (!input.expectedUpdatedAt) {
    const { error } = await query;
    if (error) {
      throw new OrganizerDatabaseError('Failed to update note');
    }
    return;
  }

  const { data, error } = await query.eq('updated_at', input.expectedUpdatedAt).select('id');
  if (error) {
    throw new OrganizerDatabaseError('Failed to update note');
  }
  if (!data || data.length === 0) {
    throw new OrganizerConflictError(EDIT_CONFLICT_MESSAGE);
  }
}

async function cleanupRemovedAttachments(currentUrls: string[], newUrls: string[]): Promise<void> {
  if (!Array.isArray(currentUrls) || currentUrls.length === 0) {
    return;
  }

  const removed = findRemovedUrls(currentUrls, newUrls);
  if (removed.length === 0) {
    return;
  }

  const paths = collectFilePathsToDelete(removed);
  await deleteAttachmentsFromStorage(paths);
}

export async function deleteNote(input: DeleteNoteInput): Promise<void> {
  if (!input.noteId) {
    throw new OrganizerValidationError('Note ID is required');
  }

  const { organizationId } = await authenticateOrganizer(input.authHeader, input.organizationId);
  const note = await fetchNoteWithBookingId(input.noteId);

  await verifyBookingBelongsToOrg({
    bookingId: note.booking_id,
    organizationId,
  });

  const attachmentUrls = Array.isArray(note.attachments) ? (note.attachments as string[]) : [];
  const paths = collectFilePathsToDelete(attachmentUrls);
  await deleteAttachmentsFromStorage(paths);

  const { error } = await getSupabaseAdmin().from('booking_notes').delete().eq('id', input.noteId);

  if (error) {
    throw new OrganizerDatabaseError('Failed to delete note');
  }
}
