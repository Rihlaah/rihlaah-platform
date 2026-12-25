import { isAppDisabled, throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';
import { serverMessage } from '@/lib/i18n/server/server-messages';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { ValidatedCsvBookingRow } from './csv-booking-row-schema';

export interface BookingPilgrimRef {
  bookingPilgrimId: string;
  row: ValidatedCsvBookingRow;
}

/** Where the import runs and who runs it (the organizer's auth user id). */
export interface ImportScope {
  organizationId: string;
  actorAuthUserId: string;
}

export interface AttachInput extends ImportScope {
  bookingId: string;
  pilgrimRefs: BookingPilgrimRef[];
}

export interface AttachOutcome {
  pilgrimsAttached: number;
  errors: string[];
}

interface CompletionRpcPilgrim {
  booking_pilgrim_id: string;
  auth_user_id: string | null;
  first_name: string;
  last_name: string;
  email: string;
  birthdate: string;
  gender: string;
  phone: string;
  address: string;
  postal_code: string;
  city: string;
  passport_number: string;
  passport_expiry_date: string;
  nationality: string;
  medical_conditions: never[];
  wheelchair_usage: boolean;
  preferred_roomtype: string;
}

async function issueCompletionToken(bookingId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_generate_booking_completion_token', {
    p_booking_id: bookingId,
  });
  if (error) {
    throw new Error(`Failed to issue completion token: ${error.message}`);
  }
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.token) {
    throw new Error('Completion token RPC returned no token');
  }
  return row.token as string;
}

function buildPilgrimPayload(
  ref: BookingPilgrimRef,
  authUserId: string | null,
): CompletionRpcPilgrim {
  const { row } = ref;
  return {
    booking_pilgrim_id: ref.bookingPilgrimId,
    auth_user_id: authUserId,
    first_name: row.pilgrim_first_name,
    last_name: row.pilgrim_last_name,
    email: row.pilgrim_email,
    birthdate: row.pilgrim_birthdate,
    gender: row.pilgrim_gender ?? '',
    phone: row.pilgrim_phone ?? '',
    address: row.pilgrim_address,
    postal_code: row.pilgrim_postal_code,
    city: row.pilgrim_city,
    passport_number: '',
    passport_expiry_date: '',
    nationality: '',
    medical_conditions: [],
    wheelchair_usage: false,
    preferred_roomtype: row.room_type_label,
  };
}

// Card #587: logins come from provision-account (no fixed password, F2).
async function provisionPilgrimLogin(email: string, scope: ImportScope): Promise<string> {
  const account = await provisionAccount({
    email,
    organizationId: scope.organizationId,
    role: 'pilgrim',
    actorAuthUserId: scope.actorAuthUserId,
  });
  return account.authUserId;
}

async function resolveAuthUserIds(
  refs: BookingPilgrimRef[],
  scope: ImportScope,
): Promise<Map<string, string>> {
  const results = new Map<string, string>();
  for (const ref of refs) {
    const email = ref.row.pilgrim_email;
    if (!results.has(email)) {
      results.set(email, await provisionPilgrimLogin(email, scope));
    }
  }
  return results;
}

async function callCompletionRpc(token: string, pilgrims: CompletionRpcPilgrim[]): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc('rpc_complete_booking_with_pilgrims', {
    p_token: token,
    p_pilgrims_data: pilgrims,
  });
  if (error) {
    throwIfAppDisabled(error);
    throw new Error(`Completion RPC failed: ${error.message}`);
  }
}

async function describeAttachError(error: unknown): Promise<string> {
  if (isAppDisabled(error)) {
    return serverMessage('errors.appDisabled');
  }
  return error instanceof Error ? error.message : 'Unknown attach error';
}

export async function attachPilgrimsToImportedBooking(input: AttachInput): Promise<AttachOutcome> {
  try {
    const token = await issueCompletionToken(input.bookingId);
    const emailToAuthId = await resolveAuthUserIds(input.pilgrimRefs, input);
    const payload = input.pilgrimRefs.map((ref) =>
      buildPilgrimPayload(ref, emailToAuthId.get(ref.row.pilgrim_email) ?? null),
    );
    await callCompletionRpc(token, payload);
    return { pilgrimsAttached: payload.length, errors: [] };
  } catch (err) {
    const message = await describeAttachError(err);
    return { pilgrimsAttached: 0, errors: [message] };
  }
}
