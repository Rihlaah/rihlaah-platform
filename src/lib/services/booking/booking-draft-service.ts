import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import {
  BookingNotFoundError,
  BookingRefusalError,
  BookingRpcError,
  BookingTokenError,
  BookingValidationError,
} from './booking-errors';
import {
  assertPersonsWithinScope,
  bookingPilgrimIdsOf,
  fetchCompletionTokenScope,
} from './completion-token-scope';
import { ROOM_CHOICE_RPC_ERRORS } from './room-choice-rpc-errors';

import type {
  SaveDraftParams,
  SaveDraftResult,
  UploadDraftParams,
  UploadDraftResult,
} from './booking-types';

// --- Save Draft ---

export async function saveDraft(params: SaveDraftParams): Promise<SaveDraftResult> {
  const scope = await fetchCompletionTokenScope(params.token);
  assertPersonsWithinScope({
    scope,
    submittedIds: bookingPilgrimIdsOf(params.pilgrims),
    requireAll: false,
  });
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

const DRAFT_RPC_ERRORS: ReadonlyArray<{ markers: string[]; build: () => Error }> = [
  {
    markers: ['TOKEN_NOT_FOUND', 'TOKEN_EXPIRED'],
    build: () => new BookingTokenError({ key: 'public.completeProfile.api.invalidLink' }),
  },
  {
    markers: ['BOOKING_VERSION_CONFLICT', 'Version mismatch'],
    build: () => new BookingRefusalError('BOOKING_VERSION_CONFLICT'),
  },
  {
    markers: ['BOOKING_PILGRIM_NOT_IN_TOKEN'],
    build: () =>
      new BookingValidationError({ key: 'public.completeProfile.api.personsOutOfScope' }),
  },
  ...ROOM_CHOICE_RPC_ERRORS.map(({ marker, build }) => ({ markers: [marker], build })),
];

function throwDraftRpcError(message: string | undefined): never {
  const known = DRAFT_RPC_ERRORS.find((entry) =>
    entry.markers.some((marker) => message?.includes(marker)),
  );
  if (known) {
    throw known.build();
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
  await validateTokenAndPilgrimOwnership({
    token: params.token,
    bookingPilgrimId: params.bookingPilgrimId,
  });
  validateFileType(params.file);
  validateFileSize(params.file);

  const filePath = generateDraftFilePath({
    bookingPilgrimId: params.bookingPilgrimId,
    fileName: params.file.name,
  });

  const publicUrl = await uploadDraftDocument({ filePath, file: params.file });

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

export function validateUploadInput(params: UploadDraftParams): void {
  if (!params.token) {
    throw new BookingValidationError('Token is required');
  }
  if (!params.bookingPilgrimId) {
    throw new BookingValidationError('Booking pilgrim ID is required');
  }
  if (!params.file) {
    throw new BookingValidationError({ key: 'public.completeProfile.api.noFile' });
  }
}

function assertTokenNotUsed(usedAt: string | null): void {
  if (usedAt) {
    throw new BookingTokenError({ key: 'public.completeProfile.api.invalidLink' });
  }
}

export async function validateTokenAndPilgrimOwnership(input: {
  token: string;
  bookingPilgrimId: string;
}): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('booking_completion_tokens')
    .select('booking_id, expires_at, used_at')
    .eq('token', input.token)
    .single();

  if (error || !data) {
    throw new BookingTokenError({ key: 'public.completeProfile.api.invalidLink' });
  }
  assertTokenNotUsed(data.used_at as string | null);
  if (data.expires_at && new Date(data.expires_at as string) < new Date()) {
    throw new BookingTokenError({ key: 'public.completeProfile.api.linkExpired' });
  }

  const { data: pilgrim, error: pilgrimError } = await supabase
    .from('booking_pilgrims')
    .select('id')
    .eq('id', input.bookingPilgrimId)
    .eq('booking_id', data.booking_id)
    .single();

  if (pilgrimError || !pilgrim) {
    throw new BookingNotFoundError('Booking pilgrim niet gevonden');
  }
  const scope = await fetchCompletionTokenScope(input.token);
  assertPersonsWithinScope({ scope, submittedIds: [input.bookingPilgrimId], requireAll: false });
}

function validateFileType(file: File): void {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    throw new BookingValidationError({ key: 'public.completeProfile.api.fileTypeNotAllowed' });
  }
}

function validateFileSize(file: File): void {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new BookingValidationError({ key: 'pilgrims.messages.documentTooLarge' });
  }
}

function generateDraftFilePath(input: { bookingPilgrimId: string; fileName: string }): string {
  const sanitized = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `drafts/${input.bookingPilgrimId}/${Date.now()}_${sanitized}`;
}

/**
 * Uploads the draft passport through the `document-upload` Edge Function so
 * it is encrypted at rest (card #157). Returns the public URL, which keeps
 * the exact shape previously produced by `getPublicUrl()`.
 */
async function uploadDraftDocument(input: { filePath: string; file: File }): Promise<string> {
  try {
    const uploaded = await uploadDocument({
      bucket: 'pilgrim-documents',
      path: input.filePath,
      file: input.file,
    });
    return uploaded.publicUrl;
  } catch (uploadError) {
    console.error('[booking-draft-service] document upload failed:', uploadError);
    throw new BookingRpcError('Fout bij het uploaden van het document');
  }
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
      passport_document_url: input.publicUrl,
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
