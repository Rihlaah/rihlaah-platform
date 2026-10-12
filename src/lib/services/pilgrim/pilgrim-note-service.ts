import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { deleteStorageFiles, extractStoragePath } from '../storage/storage-path-extractor';

interface NoteRecord {
  attachment_url?: string | null;
  attachment_urls?: string[] | null;
}

interface NoteUpdateBody {
  [key: string]: unknown;
  attachment_urls?: string[] | null;
}

interface UpdatedNoteResult {
  [key: string]: unknown;
  attachment_urls: string[];
  user_name: string;
}

export async function updatePilgrimNote(
  noteId: string,
  body: NoteUpdateBody,
): Promise<UpdatedNoteResult> {
  const currentNote = await fetchNote(noteId);

  if (body.attachment_urls !== undefined) {
    await cleanupRemovedAttachments(currentNote, body.attachment_urls ?? []);
  }

  const updateData = normalizeAttachmentUrls(body);
  await performNoteUpdate(noteId, updateData);
  return fetchUpdatedNote(noteId);
}

export async function deletePilgrimNote(noteId: string): Promise<void> {
  const note = await fetchNote(noteId);
  const attachmentUrls = resolveAttachmentUrls(note);

  if (attachmentUrls.length > 0) {
    await cleanupNoteAttachments(attachmentUrls);
  }

  await deleteNoteRecord(noteId);
}

async function fetchNote(noteId: string): Promise<NoteRecord> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrim_notes')
    .select('attachment_url, attachment_urls')
    .eq('id', noteId)
    .single();

  if (error || !data) {
    throw new NoteNotFoundError(noteId);
  }

  return data;
}

function resolveAttachmentUrls(note: NoteRecord): string[] {
  if (Array.isArray(note.attachment_urls)) {
    return note.attachment_urls;
  }
  return note.attachment_url ? [note.attachment_url] : [];
}

async function cleanupRemovedAttachments(
  currentNote: NoteRecord,
  newUrls: string[],
): Promise<void> {
  const currentUrls = resolveAttachmentUrls(currentNote);
  const removedUrls = currentUrls.filter((url) => !newUrls.includes(url));

  if (removedUrls.length === 0) {
    return;
  }

  await cleanupNoteAttachments(removedUrls);
}

async function cleanupNoteAttachments(urls: string[]): Promise<void> {
  const filePaths = urls
    .filter((url): url is string => typeof url === 'string' && url.length > 0)
    .map((url) => extractStoragePath(url, 'note-attachments'))
    .filter((path): path is string => path !== null);

  if (filePaths.length > 0) {
    await deleteStorageFiles('note-attachments', filePaths);
  }
}

const NOTE_UPDATABLE_FIELDS = [
  'note_text',
  'contact_method',
  'contact_reason',
  'attachment_url',
  'attachment_urls',
] as const;

function pickAllowedNoteFields(body: NoteUpdateBody): Record<string, unknown> {
  const allowed: Record<string, unknown> = {};
  for (const field of NOTE_UPDATABLE_FIELDS) {
    if (field in body) {
      allowed[field] = body[field];
    }
  }
  return allowed;
}

function normalizeAttachmentUrls(body: NoteUpdateBody): Record<string, unknown> {
  const updateData = pickAllowedNoteFields(body);
  updateData.updated_at = new Date().toISOString();

  if (updateData.attachment_urls === null) {
    updateData.attachment_urls = [];
  }

  return updateData;
}

async function performNoteUpdate(
  noteId: string,
  updateData: Record<string, unknown>,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('pilgrim_notes').update(updateData).eq('id', noteId);

  if (error) {
    throw error;
  }
}

async function fetchUpdatedNote(noteId: string): Promise<UpdatedNoteResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('pilgrim_notes')
    .select('*, user:users(first_name, last_name)')
    .eq('id', noteId)
    .single();

  if (error || !data) {
    throw error ?? new NoteNotFoundError(noteId);
  }

  const userName = resolveUserName(data);
  const attachmentUrls = resolveNoteAttachmentUrls(data);

  return { ...data, attachment_urls: attachmentUrls, user_name: userName };
}

// A null author means the note was written by a Rihlaah admin acting as
// organizer -- no automated process writes notes, so a null user_id always
// means that. A missing join on a non-null user_id stays "Onbekende
// gebruiker" instead.
function resolveUserName(note: Record<string, unknown>): string {
  if (note.user_id === null) {
    return 'Administrator';
  }

  const defaultName = 'Onbekende gebruiker';
  const user = Array.isArray(note.user) ? note.user[0] : note.user;

  if (!user || typeof user !== 'object') {
    return defaultName;
  }

  const typedUser = user as Record<string, unknown>;
  if (typedUser.first_name && typedUser.last_name) {
    return `${typedUser.first_name} ${typedUser.last_name}`;
  }

  return defaultName;
}

function resolveNoteAttachmentUrls(note: Record<string, unknown>): string[] {
  if (Array.isArray(note.attachment_urls)) {
    return note.attachment_urls as string[];
  }
  if (note.attachment_url) {
    return [note.attachment_url as string];
  }
  return [];
}

async function deleteNoteRecord(noteId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from('pilgrim_notes').delete().eq('id', noteId);

  if (error) {
    throw error;
  }
}

export class NoteNotFoundError extends Error {
  constructor(noteId: string) {
    super(`Note not found: ${noteId}`);
    this.name = 'NoteNotFoundError';
  }
}
