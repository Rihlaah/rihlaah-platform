// Card #605: the passport photo ("Pasfoto") upload of complete-profile. Works
// like the passport copy draft (profile token, no login): the cropped 200 x
// 200 JPEG goes through document-upload (encrypted at rest) into drafts/ and
// its URL is kept on booking_pilgrims.passport_photo_url until completion
// moves it into pilgrim_documents.

import { PASSPORT_PHOTO_DOCUMENT_TYPE } from '@/lib/passport-photo/passport-photo-rules';
import { passportPhotoRejectionOfFile } from '@/lib/passport-photo/validate-passport-photo';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { validateTokenAndPilgrimOwnership, validateUploadInput } from './booking-draft-service';
import { BookingRpcError, BookingValidationError } from './booking-errors';

import type { UploadDraftParams, UploadDraftResult } from './booking-types';
import type { PassportPhotoRejection } from '@/lib/passport-photo/validate-passport-photo';

const BUCKET = 'pilgrim-documents';
const BUCKET_URL_SEPARATOR = `/${BUCKET}/`;

function draftPhotoPath(bookingPilgrimId: string): string {
  return `drafts/${bookingPilgrimId}/pasfoto_${Date.now()}.jpg`;
}

// Card #703: the refusal is a catalog key, answered in the language of the request.
const REJECTION_KEYS: Record<PassportPhotoRejection, string> = {
  not_jpeg: 'pilgrims.passportPhoto.messages.notJpeg',
  wrong_dimensions: 'pilgrims.passportPhoto.messages.wrongDimensions',
  too_small: 'pilgrims.passportPhoto.messages.tooSmallFile',
  too_large: 'pilgrims.passportPhoto.messages.tooLargeFile',
};

async function assertValidPassportPhoto(file: File): Promise<void> {
  const rejection = await passportPhotoRejectionOfFile(file);
  if (rejection) {
    throw new BookingValidationError({ key: REJECTION_KEYS[rejection] });
  }
}

async function uploadPhotoDocument(path: string, file: File): Promise<string> {
  try {
    const uploaded = await uploadDocument({
      bucket: BUCKET,
      path,
      file,
      documentType: PASSPORT_PHOTO_DOCUMENT_TYPE,
    });
    return uploaded.publicUrl;
  } catch (uploadError) {
    console.error('[booking-photo-draft-service] photo upload failed:', uploadError);
    throw new BookingRpcError('Fout bij het uploaden van de pasfoto');
  }
}

async function fetchPreviousPhotoUrl(bookingPilgrimId: string): Promise<string | null> {
  const { data } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('passport_photo_url')
    .eq('id', bookingPilgrimId)
    .maybeSingle();
  return (data?.passport_photo_url as string | null) ?? null;
}

function draftPathOf(url: string | null): string | null {
  const path = url?.split(BUCKET_URL_SEPARATOR)[1];
  return path?.startsWith('drafts/') ? path : null;
}

async function removeDraftFile(path: string | null): Promise<void> {
  if (path) {
    await getSupabaseAdmin().storage.from(BUCKET).remove([path]);
  }
}

async function savePhotoUrl(bookingPilgrimId: string, publicUrl: string, path: string) {
  const { error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .update({ passport_photo_url: publicUrl, updated_at: new Date().toISOString() })
    .eq('id', bookingPilgrimId);
  if (error) {
    await removeDraftFile(path);
    throw new BookingRpcError('Fout bij het opslaan van de pasfoto');
  }
}

/** Validates, stores and links the cropped photo; a replaced draft photo is removed. */
export async function uploadPassportPhotoDraft(
  params: UploadDraftParams,
): Promise<UploadDraftResult> {
  validateUploadInput(params);
  await validateTokenAndPilgrimOwnership(params);
  await assertValidPassportPhoto(params.file);
  const previousPath = draftPathOf(await fetchPreviousPhotoUrl(params.bookingPilgrimId));
  const filePath = draftPhotoPath(params.bookingPilgrimId);
  const publicUrl = await uploadPhotoDocument(filePath, params.file);
  await savePhotoUrl(params.bookingPilgrimId, publicUrl, filePath);
  await removeDraftFile(previousPath);
  return { success: true, url: publicUrl, fileName: params.file.name, filePath };
}
