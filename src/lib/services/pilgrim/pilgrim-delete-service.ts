import { APP_ORGANIZER_ROLE } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { deleteStorageFiles, extractStoragePath } from '../storage/storage-path-extractor';

interface PilgrimRecord {
  id: string;
  auth_user_id: string | null;
  organization_id: string;
  profile_photo_url: string | null;
}

export async function deletePilgrim(pilgrimId: string): Promise<PilgrimRecord> {
  const pilgrim = await fetchPilgrimForDeletion(pilgrimId);
  await assertPilgrimHasNoBooking(pilgrimId);

  if (pilgrim.auth_user_id) {
    await cleanupPilgrimStorage(pilgrim);
  }

  await removeRoomAssignments(pilgrimId);
  await deletePilgrimRecord(pilgrimId);

  if (pilgrim.auth_user_id) {
    await deletePublicUserRecord(pilgrim);
  }

  return pilgrim;
}

async function fetchPilgrimForDeletion(pilgrimId: string): Promise<PilgrimRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrims')
    .select('id, auth_user_id, organization_id, profile_photo_url')
    .eq('id', pilgrimId)
    .single();

  if (error || !data) {
    throw new PilgrimNotFoundError(pilgrimId);
  }

  return data;
}

async function hasRowsFor(
  table: 'booking_pilgrims' | 'bookings',
  column: 'pilgrim_id' | 'main_pilgrim_id',
  pilgrimId: string,
): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from(table)
    .select('id')
    .eq(column, pilgrimId)
    .limit(1);

  if (error) {
    throw error;
  }
  return (data?.length ?? 0) > 0;
}

// Bookings (and their payments) hang off the pilgrim; deleting the pilgrim
// would orphan them, so a pilgrim with any booking is never deleted.
async function assertPilgrimHasNoBooking(pilgrimId: string): Promise<void> {
  const [isMainBooker, isOnBooking] = await Promise.all([
    hasRowsFor('bookings', 'main_pilgrim_id', pilgrimId),
    hasRowsFor('booking_pilgrims', 'pilgrim_id', pilgrimId),
  ]);
  if (isMainBooker || isOnBooking) {
    throw new PilgrimHasBookingError(pilgrimId);
  }
}

async function cleanupPilgrimStorage(pilgrim: PilgrimRecord): Promise<void> {
  const photoPaths = collectPhotoPaths(pilgrim);
  const documentPaths = await collectDocumentPaths(pilgrim.id);
  const attachmentPaths = await collectNotePaths(pilgrim.id);

  await Promise.all([
    deleteStorageFiles('pilgrim-photos', photoPaths),
    deleteStorageFiles('pilgrim-documents', documentPaths),
    deleteStorageFiles('note-attachments', attachmentPaths),
  ]);
}

function collectPhotoPaths(pilgrim: PilgrimRecord): string[] {
  if (!pilgrim.profile_photo_url) {
    return [];
  }
  const path = extractStoragePath(pilgrim.profile_photo_url, 'pilgrim-photos');
  return path ? [path] : [];
}

async function collectDocumentPaths(pilgrimId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data: documents } = await supabase
    .from('pilgrim_documents')
    .select('document_url')
    .eq('pilgrim_id', pilgrimId);

  if (!documents) {
    return [];
  }

  return documents
    .map((doc) => extractStoragePath(doc.document_url, 'pilgrim-documents'))
    .filter((path): path is string => path !== null);
}

async function collectNotePaths(pilgrimId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data: notes } = await supabase
    .from('pilgrim_notes')
    .select('attachment_urls')
    .eq('pilgrim_id', pilgrimId);

  if (!notes) {
    return [];
  }

  const paths: string[] = [];
  for (const note of notes) {
    if (!Array.isArray(note.attachment_urls)) {
      continue;
    }
    for (const url of note.attachment_urls) {
      if (typeof url !== 'string' || !url) {
        continue;
      }
      const path = extractStoragePath(url, 'note-attachments');
      if (path) {
        paths.push(path);
      }
    }
  }
  return paths;
}

async function removeRoomAssignments(pilgrimId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data: assignments } = await supabase
    .from('room_assignments')
    .select('id')
    .eq('pilgrim_id', pilgrimId);

  if (!assignments || assignments.length === 0) {
    return;
  }

  const assignmentIds = assignments.map((assignment) => assignment.id);
  await supabase.from('room_assignments').delete().in('id', assignmentIds);
}

async function deletePilgrimRecord(pilgrimId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('pilgrims').delete().eq('id', pilgrimId);

  if (error) {
    throw error;
  }
}

// Card #817: the row can also be the person's mobile organizer role. That role
// stays; only the pilgrim role goes.
async function deletePublicUserRecord(pilgrim: PilgrimRecord): Promise<void> {
  const supabase = getSupabaseAdmin();
  const row = await findUserRow(pilgrim);
  if (row?.role?.includes(APP_ORGANIZER_ROLE)) {
    const { error } = await supabase
      .from('users')
      .update({ role: row.role.filter((role) => role !== 'pilgrim') })
      .eq('id', row.id);
    if (error) {
      throw new Error(`Failed to take the pilgrim role off the users row: ${error.message}`);
    }
    return;
  }
  await supabase
    .from('users')
    .delete()
    .eq('auth_user_id', pilgrim.auth_user_id!)
    .eq('organization_id', pilgrim.organization_id);
}

async function findUserRow(pilgrim: PilgrimRecord) {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role')
    .eq('auth_user_id', pilgrim.auth_user_id!)
    .eq('organization_id', pilgrim.organization_id)
    .maybeSingle();
  // Unknown roles: better keep a row than take another role away with it.
  if (error) {
    throw error;
  }
  return data as { id: string; role: string[] | null } | null;
}

export class PilgrimNotFoundError extends Error {
  constructor(pilgrimId: string) {
    super(`Pilgrim not found: ${pilgrimId}`);
    this.name = 'PilgrimNotFoundError';
  }
}

export class PilgrimHasBookingError extends Error {
  constructor(pilgrimId: string) {
    super(`Pilgrim has a booking: ${pilgrimId}`);
    this.name = 'PilgrimHasBookingError';
  }
}
