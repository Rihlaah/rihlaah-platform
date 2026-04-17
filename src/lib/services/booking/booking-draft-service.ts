import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  BookingNotFoundError,
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from './booking-errors';

import type {
  SaveDraftParams,
  SaveDraftResult,
  UploadDraftParams,
  UploadDraftResult,
} from './booking-types';

// --- Save Draft ---

export async function saveDraft(params: SaveDraftParams): Promise<SaveDraftResult> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('rpc_save_booking_draft', {
    p_token: params.token,
    p_pilgrims_data: params.pilgrims,
  });

  if (error) {
    throwDraftRpcError(error.message);
  }
  if (!data || data.length === 0) {
    throw new BookingRpcError('Geen data teruggekregen van de server');
  }

  return buildSaveDraftResult(data[0]);
}

function throwDraftRpcError(message: string | undefined): never {
  if (message?.includes('TOKEN_NOT_FOUND') || message?.includes('TOKEN_EXPIRED')) {
    throw new BookingTokenError('Ongeldige of verlopen link');
  }
  throw new BookingRpcError('Er is een fout opgetreden bij het opslaan van de gegevens');
}

interface RpcDraftResult {
  booking_id: string;
  pilgrims_updated: number;
}

function buildSaveDraftResult(result: RpcDraftResult): SaveDraftResult {
  return {
    ok: true,
    booking_id: result.booking_id,
    pilgrims_updated: result.pilgrims_updated,
    message: 'Gegevens tijdelijk opgeslagen',
  };
}

// --- Upload Draft ---

const ALLOWED_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];
const MAX_FILE_SIZE_MB = 10;
const BYTES_PER_KB = 1024;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * BYTES_PER_KB * BYTES_PER_KB;

export async function uploadDraft(params: UploadDraftParams): Promise<UploadDraftResult> {
  validateUploadInput(params);
  await validateTokenForUpload(params.token);
  await validateBookingPilgrimOwnership({
    token: params.token,
    bookingPilgrimId: params.bookingPilgrimId,
  });
  validateFileType(params.file);
  validateFileSize(params.file);

  const filePath = generateDraftFilePath({
    bookingPilgrimId: params.bookingPilgrimId,
    fileName: params.file.name,
  });

  const buffer = await fileToBuffer(params.file);
  await uploadToStorage({ filePath, buffer, contentType: params.file.type });
  const publicUrl = getStoragePublicUrl(filePath);

  await updatePilgrimDocumentUrl({
    bookingPilgrimId: params.bookingPilgrimId,
    publicUrl,
    filePath,
  });

  return {
    success: true,
    url: publicUrl,
    fileName: params.file.name,
    filePath,
  };
}

function validateUploadInput(params: UploadDraftParams): void {
  if (!params.token) {
    throw new BookingValidationError('Token is required');
  }
  if (!params.bookingPilgrimId) {
    throw new BookingValidationError('Booking pilgrim ID is required');
  }
  if (!params.file) {
    throw new BookingValidationError('Geen bestand geupload');
  }
}

interface TokenValidationData {
  booking_id: string;
  expires_at: string | null;
  used_at: string | null;
}

async function validateTokenForUpload(token: string): Promise<TokenValidationData> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select('booking_id, expires_at, used_at')
    .eq('token', token)
    .single();

  if (error || !data) {
    throw new BookingTokenError('Ongeldige of verlopen link');
  }
  if (data.expires_at && new Date(data.expires_at) < new Date()) {
    throw new BookingTokenError('Link is verlopen');
  }
  return data as TokenValidationData;
}

async function validateBookingPilgrimOwnership(input: {
  token: string;
  bookingPilgrimId: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();

  const { data: tokenData } = await supabase
    .from('booking_completion_tokens')
    .select('booking_id')
    .eq('token', input.token)
    .single();

  if (!tokenData) {
    throw new BookingTokenError('Ongeldige of verlopen link');
  }

  const { data: pilgrim, error } = await supabase
    .from('booking_pilgrims')
    .select('id, booking_id')
    .eq('id', input.bookingPilgrimId)
    .eq('booking_id', tokenData.booking_id)
    .single();

  if (error || !pilgrim) {
    throw new BookingNotFoundError('Booking pilgrim niet gevonden');
  }
}

function validateFileType(file: File): void {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    throw new BookingValidationError('Alleen PDF en afbeeldingen zijn toegestaan');
  }
}

function validateFileSize(file: File): void {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new BookingValidationError('Bestand is te groot. Maximum grootte is 10MB');
  }
}

function generateDraftFilePath(input: { bookingPilgrimId: string; fileName: string }): string {
  const sanitized = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `drafts/${input.bookingPilgrimId}/${Date.now()}_${sanitized}`;
}

async function fileToBuffer(file: File): Promise<Buffer> {
  const bytes = await file.arrayBuffer();
  return Buffer.from(bytes);
}

async function uploadToStorage(input: {
  filePath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.storage
    .from('pilgrim-documents')
    .upload(input.filePath, input.buffer, {
      contentType: input.contentType,
      upsert: false,
    });

  if (error) {
    throw new BookingRpcError(`Fout bij het uploaden van het document: ${error.message}`);
  }
}

function getStoragePublicUrl(filePath: string): string {
  const supabase = getSupabaseAdmin();
  const { data } = supabase.storage.from('pilgrim-documents').getPublicUrl(filePath);
  return data.publicUrl;
}

async function updatePilgrimDocumentUrl(input: {
  bookingPilgrimId: string;
  publicUrl: string;
  filePath: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('booking_pilgrims')
    .update({
      paspoort_document_url: input.publicUrl,
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.bookingPilgrimId);

  if (error) {
    await cleanupUploadedFile(input.filePath);
    throw new BookingRpcError(`Fout bij het opslaan van de document URL: ${error.message}`);
  }
}

async function cleanupUploadedFile(filePath: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.storage.from('pilgrim-documents').remove([filePath]);
}
