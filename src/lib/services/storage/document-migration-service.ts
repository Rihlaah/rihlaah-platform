import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface BookingPilgrimWithDraft {
  id: string;
  pilgrim_id: string | null;
  passport_document_url: string | null;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const STORAGE_BUCKET = 'pilgrim-documents';
const BUCKET_URL_SEPARATOR = '/pilgrim-documents/';

function extractDraftPath(draftUrl: string): string | null {
  const parts = draftUrl.split(BUCKET_URL_SEPARATOR);
  if (parts.length < 2) {
    return null;
  }

  const path = parts[1];
  return path.startsWith('drafts/') ? path : null;
}

function extractFileName(draftPath: string): string {
  return draftPath.split('/').pop() || `passport_${Date.now()}.pdf`;
}

function buildFinalPath(pilgrimId: string, fileName: string): string {
  return `${pilgrimId}_${Date.now()}_${fileName}`;
}

async function downloadDraftFile(
  supabase: SupabaseClient,
  draftPath: string,
): Promise<Blob | null> {
  const { data, error } = await supabase.storage.from(STORAGE_BUCKET).download(draftPath);

  if (error || !data) {
    console.error('[document-migration] Error downloading draft:', error);
    return null;
  }

  return data;
}

async function uploadToFinalLocation(
  supabase: SupabaseClient,
  finalPath: string,
  fileData: Blob,
): Promise<boolean> {
  const arrayBuffer = await fileData.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(finalPath, buffer, {
    contentType: fileData.type || 'application/pdf',
    upsert: false,
  });

  if (error) {
    console.error('[document-migration] Error uploading to final location:', error);
    return false;
  }

  return true;
}

function getPublicUrl(supabase: SupabaseClient, filePath: string): string {
  const { data } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
  return data.publicUrl;
}

interface DocumentRecordParams {
  supabase: SupabaseClient;
  pilgrimId: string;
  fileName: string;
  finalUrl: string;
}

async function createDocumentRecord(params: DocumentRecordParams): Promise<boolean> {
  const { error } = await params.supabase
    .from('pilgrim_documents')
    .insert({
      pilgrim_id: params.pilgrimId,
      document_name: params.fileName,
      document_url: params.finalUrl,
      document_type: 'passport',
      upload_date: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) {
    console.error('[document-migration] Error creating document record:', error);
    return false;
  }

  return true;
}

async function deleteDraftFile(supabase: SupabaseClient, draftPath: string): Promise<void> {
  const { error } = await supabase.storage.from(STORAGE_BUCKET).remove([draftPath]);

  if (error) {
    console.error('[document-migration] Error deleting draft (non-critical):', error);
  }
}

async function clearDraftUrl(supabase: SupabaseClient, bookingPilgrimId: string): Promise<void> {
  const { error } = await supabase
    .from('booking_pilgrims')
    .update({ passport_document_url: null })
    .eq('id', bookingPilgrimId);

  if (error) {
    console.error('[document-migration] Error clearing draft URL (non-critical):', error);
  }
}

async function cleanupFailedUpload(supabase: SupabaseClient, finalPath: string): Promise<void> {
  await supabase.storage.from(STORAGE_BUCKET).remove([finalPath]);
}

// ---------------------------------------------------------------------------
// Single pilgrim migration
// ---------------------------------------------------------------------------

async function migrateSinglePilgrimDocument(
  supabase: SupabaseClient,
  pilgrim: BookingPilgrimWithDraft,
): Promise<void> {
  if (!pilgrim.passport_document_url || !pilgrim.pilgrim_id) {
    return;
  }

  const draftPath = extractDraftPath(pilgrim.passport_document_url);
  if (!draftPath) {
    return;
  }

  const fileData = await downloadDraftFile(supabase, draftPath);
  if (!fileData) {
    return;
  }

  const fileName = extractFileName(draftPath);
  const finalPath = buildFinalPath(pilgrim.pilgrim_id, fileName);

  const uploaded = await uploadToFinalLocation(supabase, finalPath, fileData);
  if (!uploaded) {
    return;
  }

  const finalUrl = getPublicUrl(supabase, finalPath);
  const recorded = await createDocumentRecord({
    supabase,
    pilgrimId: pilgrim.pilgrim_id,
    fileName,
    finalUrl,
  });

  if (!recorded) {
    await cleanupFailedUpload(supabase, finalPath);
    return;
  }

  await deleteDraftFile(supabase, draftPath);
  await clearDraftUrl(supabase, pilgrim.id);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

async function fetchPilgrimsWithDrafts(
  supabase: SupabaseClient,
  bookingId: string,
): Promise<BookingPilgrimWithDraft[]> {
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('id, pilgrim_id, passport_document_url')
    .eq('booking_id', bookingId)
    .not('passport_document_url', 'is', null);

  if (error) {
    throw new Error(`Failed to fetch booking_pilgrims: ${error.message}`);
  }

  return (data as BookingPilgrimWithDraft[]) ?? [];
}

/**
 * Migrate draft documents from drafts/ to final location.
 * Creates pilgrim_documents records and cleans up drafts.
 * Non-critical — errors per pilgrim are logged but don't stop others.
 */
export async function migrateDraftDocuments(bookingId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  const pilgrims = await fetchPilgrimsWithDrafts(supabase, bookingId);

  if (pilgrims.length === 0) {
    return;
  }

  for (const pilgrim of pilgrims) {
    try {
      await migrateSinglePilgrimDocument(supabase, pilgrim);
    } catch (error) {
      console.error(
        `[document-migration] Error migrating document for pilgrim ${pilgrim.id}:`,
        error,
      );
    }
  }
}
