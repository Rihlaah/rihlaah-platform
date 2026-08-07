import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

// ── Types ───────────────────────────────────────────────────────────────

interface SaveDraftResult {
  bookingId: string;
  pilgrimsUpdated: number;
}

interface UploadDraftParams {
  token: string;
  bookingPilgrimId: string;
  file: File;
}

interface UploadDraftResult {
  url: string;
  fileName: string;
  filePath: string;
}

// ── Constants ────────────────────────────────────────────────────────────

const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;

// ── Error Classes ───────────────────────────────────────────────────────

export class DraftValidationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'DraftValidationError';
    this.statusCode = statusCode;
  }
}

// ── Save Draft ──────────────────────────────────────────────────────────

export async function saveDraft(token: string, pilgrims: unknown[]): Promise<SaveDraftResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_save_booking_draft', {
    p_token: token,
    p_pilgrims_data: pilgrims,
  });

  if (error) {
    handleSaveDraftError(error);
  }
  if (!data?.length) {
    throw new Error('Geen data teruggekregen van de server');
  }
  return { bookingId: data[0].booking_id, pilgrimsUpdated: data[0].pilgrims_updated };
}

function handleSaveDraftError(error: { message?: string }): never {
  if (error.message?.includes('TOKEN_NOT_FOUND') || error.message?.includes('TOKEN_EXPIRED')) {
    throw new DraftValidationError('Ongeldige of verlopen link', HTTP_BAD_REQUEST);
  }
  throw new Error('Er is een fout opgetreden bij het opslaan van de gegevens');
}

// ── Upload Draft ────────────────────────────────────────────────────────

const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const MAX_FILE_SIZE_BYTES = 10_485_760;

export async function uploadDraftDocument(params: UploadDraftParams): Promise<UploadDraftResult> {
  const { token, bookingPilgrimId, file } = params;

  validateFileInput(file);
  const bookingId = await validateTokenAndGetBookingId(token);
  await verifyPilgrimBelongsToBooking(bookingPilgrimId, bookingId);

  const filePath = buildFilePath(bookingPilgrimId, file.name);
  const publicUrl = await uploadEncryptedDraftDocument(filePath, file);

  await updatePilgrimDocumentUrl(bookingPilgrimId, publicUrl, filePath);

  return { url: publicUrl, fileName: file.name, filePath };
}

function validateFileInput(file: File): void {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    throw new DraftValidationError('Alleen PDF en afbeeldingen zijn toegestaan', HTTP_BAD_REQUEST);
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new DraftValidationError(
      'Bestand is te groot. Maximum grootte is 10MB',
      HTTP_BAD_REQUEST,
    );
  }
}

async function validateTokenAndGetBookingId(token: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select('booking_id, expires_at, used_at')
    .eq('token', token)
    .single();

  if (error || !data) {
    throw new DraftValidationError('Ongeldige of verlopen link', HTTP_BAD_REQUEST);
  }
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    throw new DraftValidationError('Link is verlopen', HTTP_BAD_REQUEST);
  }
  return data.booking_id;
}

async function verifyPilgrimBelongsToBooking(
  bookingPilgrimId: string,
  bookingId: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_pilgrims')
    .select('id')
    .eq('id', bookingPilgrimId)
    .eq('booking_id', bookingId)
    .single();

  if (error || !data) {
    throw new DraftValidationError('Booking pilgrim niet gevonden', HTTP_NOT_FOUND);
  }
}

function buildFilePath(bookingPilgrimId: string, originalFileName: string): string {
  const timestamp = Date.now();
  const sanitizedName = originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `drafts/${bookingPilgrimId}/${timestamp}_${sanitizedName}`;
}

/**
 * Uploads the draft passport through the `document-upload` Edge Function so
 * it is encrypted at rest (card #157). Returns the public URL, which keeps
 * the exact shape previously produced by `getPublicUrl()`.
 */
async function uploadEncryptedDraftDocument(filePath: string, file: File): Promise<string> {
  try {
    const uploaded = await uploadDocument({
      bucket: 'pilgrim-documents',
      path: filePath,
      file,
    });
    return uploaded.publicUrl;
  } catch (uploadError) {
    console.error('[draft-service] document upload failed:', uploadError);
    throw new Error('Fout bij het uploaden van het document', { cause: uploadError });
  }
}

async function updatePilgrimDocumentUrl(
  bookingPilgrimId: string,
  publicUrl: string,
  filePath: string,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('booking_pilgrims')
    .update({ passport_document_url: publicUrl, updated_at: new Date().toISOString() })
    .eq('id', bookingPilgrimId);

  if (error) {
    await supabase.storage.from('pilgrim-documents').remove([filePath]);
    throw new Error(`Fout bij het opslaan van de document URL: ${error.message}`);
  }
}
