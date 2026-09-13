/**
 * Redeems a passport-update token from the public
 * `/pelgrim/update-passport` page (card #250).
 *
 * The token is classified before anything is written so an invalid link never
 * causes an upload. When the RPC rejects the new passport the uploaded file is
 * removed again, and an insufficient passport additionally earns the pilgrim a
 * fresh link — the redemption RPC leaves the old token live, but issuing the
 * replacement revokes it.
 */
import {
  classifyPassportUpdateToken,
  findPassportUpdateTokenByToken,
  PassportUpdateError,
  updatePilgrimPassportByToken,
} from '@/lib/repositories/passport/passport-update-token-repository';
import { uploadDocument } from '@/lib/repositories/secure-document-repository';
import { sendPassportUpdateLink } from '@/lib/services/pilgrim/passport-update-link-service';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  InsufficientTrip,
  PassportUpdateErrorCode,
  PassportUpdateTokenState,
  PassportUpdateTokenWithPilgrim,
} from '@/lib/repositories/passport/passport-update-token-repository';

// --- Types ---

export interface SubmitPassportUpdateInput {
  token: string;
  passportNumber: string;
  passportExpiryDate: string;
  file: File;
}

export type SubmitPassportUpdateResult =
  | { ok: true; tripsChecked: number; alertsResolved: number }
  | {
      ok: false;
      code: PassportUpdateErrorCode;
      failingTrips?: InsufficientTrip[];
      newLinkSent?: boolean;
    };

const DOCUMENT_BUCKET = 'pilgrim-documents';
const UNSAFE_FILENAME_CHARACTERS = /[^a-zA-Z0-9._-]/g;

const DEAD_TOKEN_CODES: Record<
  Exclude<PassportUpdateTokenState, 'live'>,
  PassportUpdateErrorCode
> = {
  revoked: 'TOKEN_REVOKED',
  used: 'TOKEN_ALREADY_USED',
  expired: 'TOKEN_EXPIRED',
};

// --- Helpers ---

function buildDocumentPath(pilgrimId: string, fileName: string): string {
  const sanitized = fileName.replace(UNSAFE_FILENAME_CHARACTERS, '_');
  return `${pilgrimId}_${Date.now()}_${sanitized}`;
}

async function removeUploadedDocument(path: string): Promise<void> {
  try {
    await getSupabaseAdmin().storage.from(DOCUMENT_BUCKET).remove([path]);
  } catch (error) {
    console.error('[passport-update] failed to remove the orphaned upload', error);
  }
}

function toErrorCode(error: unknown): PassportUpdateErrorCode {
  return error instanceof PassportUpdateError ? error.code : 'UNKNOWN';
}

function toFailingTrips(error: unknown): InsufficientTrip[] {
  return error instanceof PassportUpdateError ? error.failingTrips : [];
}

/** Never throws: a failed resend must not mask the insufficient-passport answer. */
async function resendPassportUpdateLink(record: PassportUpdateTokenWithPilgrim): Promise<boolean> {
  try {
    const outcome = await sendPassportUpdateLink({
      pilgrimId: record.pilgrim_id,
      tripId: record.trip_id,
      reuseActiveToken: false,
    });
    return outcome.sent;
  } catch (error) {
    console.error('[passport-update] failed to send a replacement link', error);
    return false;
  }
}

async function handleRedemptionFailure(
  record: PassportUpdateTokenWithPilgrim,
  error: unknown,
): Promise<SubmitPassportUpdateResult> {
  const code = toErrorCode(error);
  if (code !== 'PASSPORT_STILL_INSUFFICIENT') {
    return { ok: false, code };
  }
  return {
    ok: false,
    code,
    failingTrips: toFailingTrips(error),
    newLinkSent: await resendPassportUpdateLink(record),
  };
}

async function redeemWithDocument(
  record: PassportUpdateTokenWithPilgrim,
  input: SubmitPassportUpdateInput,
): Promise<SubmitPassportUpdateResult> {
  const uploaded = await uploadDocument({
    bucket: DOCUMENT_BUCKET,
    path: buildDocumentPath(record.pilgrim_id, input.file.name),
    file: input.file,
  });

  try {
    const result = await updatePilgrimPassportByToken({
      token: input.token,
      passportNumber: input.passportNumber,
      passportExpiryDate: input.passportExpiryDate,
      documentName: input.file.name,
      documentUrl: uploaded.publicUrl,
    });
    return { ok: true, tripsChecked: result.tripsChecked, alertsResolved: result.alertsResolved };
  } catch (error) {
    await removeUploadedDocument(uploaded.path);
    return handleRedemptionFailure(record, error);
  }
}

// --- Entry point ---

export async function submitPassportUpdate(
  input: SubmitPassportUpdateInput,
): Promise<SubmitPassportUpdateResult> {
  const record = await findPassportUpdateTokenByToken(input.token);
  if (!record) {
    return { ok: false, code: 'TOKEN_NOT_FOUND' };
  }

  const state = classifyPassportUpdateToken(record);
  if (state !== 'live') {
    return { ok: false, code: DEAD_TOKEN_CODES[state] };
  }

  return redeemWithDocument(record, input);
}
