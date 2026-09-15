import { getSupabaseAdmin } from '@/lib/supabase/admin';

// --- Types ---

export interface PassportUpdateTokenRecord {
  id: string;
  pilgrim_id: string;
  trip_id: string | null;
  token: string;
  expires_at: string;
  used_at: string | null;
  revoked_at: string | null;
  created_at: string;
}

export interface PassportUpdateTokenPilgrim {
  id: string;
  first_name: string | null;
  last_name: string | null;
  organization_id: string;
}

export type PassportUpdateTokenWithPilgrim = PassportUpdateTokenRecord & {
  pilgrim: PassportUpdateTokenPilgrim;
};

export interface IssuedPassportUpdateToken {
  id: string;
  pilgrimId: string;
  tripId: string | null;
  token: string;
  expiresAt: string;
  isNew: boolean;
}

export interface UpdatePilgrimPassportInput {
  token: string;
  passportNumber: string;
  passportExpiryDate: string;
  documentName?: string | null;
  documentUrl?: string | null;
}

export interface UpdatePilgrimPassportResult {
  pilgrimId: string;
  tripsChecked: number;
  alertsResolved: number;
}

export type PassportUpdateTokenState = 'live' | 'revoked' | 'used' | 'expired';

// --- Errors ---

export type PassportUpdateErrorCode =
  | 'TOKEN_NOT_FOUND'
  | 'TOKEN_REVOKED'
  | 'TOKEN_ALREADY_USED'
  | 'TOKEN_EXPIRED'
  | 'PASSPORT_NUMBER_REQUIRED'
  | 'PASSPORT_EXPIRY_REQUIRED'
  | 'PASSPORT_STILL_INSUFFICIENT'
  | 'UNKNOWN';

export interface InsufficientTrip {
  trip_id: string;
  trip_name: string;
  end_date: string;
  required_until: string;
}

export class PassportUpdateError extends Error {
  readonly code: PassportUpdateErrorCode;
  readonly failingTrips: InsufficientTrip[];

  constructor(code: PassportUpdateErrorCode, failingTrips: InsufficientTrip[] = []) {
    super(code);
    this.name = 'PassportUpdateError';
    this.code = code;
    this.failingTrips = failingTrips;
  }
}

const PASSPORT_UPDATE_ERROR_CODES: readonly PassportUpdateErrorCode[] = [
  'TOKEN_NOT_FOUND',
  'TOKEN_REVOKED',
  'TOKEN_ALREADY_USED',
  'TOKEN_EXPIRED',
  'PASSPORT_NUMBER_REQUIRED',
  'PASSPORT_EXPIRY_REQUIRED',
  'PASSPORT_STILL_INSUFFICIENT',
];

function toPassportUpdateErrorCode(message: string | undefined): PassportUpdateErrorCode {
  const normalized = (message ?? '').trim();
  const matched = PASSPORT_UPDATE_ERROR_CODES.find((code) => normalized.includes(code));
  return matched ?? 'UNKNOWN';
}

function parseInsufficientTrips(details: string | null | undefined): InsufficientTrip[] {
  if (!details) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(details);
    return Array.isArray(parsed) ? (parsed as InsufficientTrip[]) : [];
  } catch {
    return [];
  }
}

export function parsePassportUpdateError(
  error: { message?: string; details?: string | null } | null | undefined,
): PassportUpdateError {
  const code = toPassportUpdateErrorCode(error?.message);
  const failingTrips =
    code === 'PASSPORT_STILL_INSUFFICIENT' ? parseInsufficientTrips(error?.details) : [];
  return new PassportUpdateError(code, failingTrips);
}

// --- Pure helpers ---

export function classifyPassportUpdateToken(
  record: PassportUpdateTokenRecord,
  now: Date = new Date(),
): PassportUpdateTokenState {
  if (record.revoked_at) {
    return 'revoked';
  }
  if (record.used_at) {
    return 'used';
  }
  if (new Date(record.expires_at).getTime() <= now.getTime()) {
    return 'expired';
  }
  return 'live';
}

// --- Generation ---

interface IssuedTokenRow {
  id: string;
  pilgrim_id: string;
  trip_id: string | null;
  token: string;
  expires_at: string;
  is_new: boolean;
}

function firstRow<T>(data: unknown): T | null {
  if (Array.isArray(data)) {
    return (data[0] as T | undefined) ?? null;
  }
  return (data as T | null) ?? null;
}

function mapIssuedToken(row: IssuedTokenRow): IssuedPassportUpdateToken {
  return {
    id: row.id,
    pilgrimId: row.pilgrim_id,
    tripId: row.trip_id,
    token: row.token,
    expiresAt: row.expires_at,
    isNew: row.is_new,
  };
}

export async function generatePassportUpdateToken(input: {
  pilgrimId: string;
  tripId?: string | null;
  reuseActive?: boolean;
}): Promise<IssuedPassportUpdateToken> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_generate_passport_update_token', {
    p_pilgrim_id: input.pilgrimId,
    p_trip_id: input.tripId ?? null,
    p_reuse_active: input.reuseActive ?? false,
  });

  if (error) {
    throw new Error(`Failed to generate passport update token: ${error.message}`);
  }
  const row = firstRow<IssuedTokenRow>(data);
  if (!row) {
    throw new Error('Passport update token RPC returned no rows');
  }
  return mapIssuedToken(row);
}

// --- Lookup ---

const TOKEN_SELECT =
  'id, pilgrim_id, trip_id, token, expires_at, used_at, revoked_at, created_at, ' +
  'pilgrims!inner(id, first_name, last_name, organization_id)';

type RawTokenRow = PassportUpdateTokenRecord & {
  pilgrims: PassportUpdateTokenPilgrim | PassportUpdateTokenPilgrim[] | null;
};

function normalizeTokenRow(row: RawTokenRow | null): PassportUpdateTokenWithPilgrim | null {
  if (!row) {
    return null;
  }
  const { pilgrims, ...record } = row;
  const pilgrim = Array.isArray(pilgrims) ? pilgrims[0] : pilgrims;
  return pilgrim ? { ...record, pilgrim } : null;
}

async function findPassportUpdateTokenBy(
  column: 'token' | 'id',
  value: string,
): Promise<PassportUpdateTokenWithPilgrim | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('passport_update_tokens')
    .select(TOKEN_SELECT)
    .eq(column, value)
    .maybeSingle();

  if (error) {
    throw new Error(`Failed to load passport update token: ${error.message}`);
  }
  return normalizeTokenRow(data as unknown as RawTokenRow | null);
}

export async function findPassportUpdateTokenByToken(
  token: string,
): Promise<PassportUpdateTokenWithPilgrim | null> {
  return findPassportUpdateTokenBy('token', token);
}

export async function findPassportUpdateTokenById(
  id: string,
): Promise<PassportUpdateTokenWithPilgrim | null> {
  return findPassportUpdateTokenBy('id', id);
}

// --- Revocation ---

export async function revokePassportUpdateTokensForPilgrim(pilgrimId: string): Promise<number> {
  const { data, error } = await getSupabaseAdmin()
    .from('passport_update_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('pilgrim_id', pilgrimId)
    .is('revoked_at', null)
    .select('id');

  if (error) {
    throw new Error(`Failed to revoke passport update tokens: ${error.message}`);
  }
  return data?.length ?? 0;
}

export async function revokePassportUpdateToken(id: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('passport_update_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', id);

  if (error) {
    throw new Error(`Failed to revoke passport update token: ${error.message}`);
  }
}

// --- Redemption ---

interface UpdatePassportRow {
  pilgrim_id: string;
  trips_checked: number;
  alerts_resolved: number;
}

interface RpcFailure {
  message?: string;
  details?: string | null;
}

interface RpcEnvelope {
  data: unknown;
  error: RpcFailure | null;
}

function buildUpdatePassportParams(input: UpdatePilgrimPassportInput): Record<string, unknown> {
  return {
    p_token: input.token,
    p_passport_number: input.passportNumber,
    p_passport_expiry_date: input.passportExpiryDate,
    p_document_name: input.documentName ?? null,
    p_document_url: input.documentUrl ?? null,
  };
}

async function callUpdatePassportRpc(input: UpdatePilgrimPassportInput): Promise<RpcEnvelope> {
  try {
    const params = buildUpdatePassportParams(input);
    return (await getSupabaseAdmin().rpc('rpc_update_pilgrim_passport', params)) as RpcEnvelope;
  } catch (caught) {
    throw parsePassportUpdateError(caught as RpcFailure);
  }
}

export async function updatePilgrimPassportByToken(
  input: UpdatePilgrimPassportInput,
): Promise<UpdatePilgrimPassportResult> {
  const { data, error } = await callUpdatePassportRpc(input);
  if (error) {
    throw parsePassportUpdateError(error);
  }
  const row = firstRow<UpdatePassportRow>(data);
  if (!row) {
    throw new PassportUpdateError('TOKEN_NOT_FOUND');
  }
  return {
    pilgrimId: row.pilgrim_id,
    tripsChecked: row.trips_checked,
    alertsResolved: row.alerts_resolved,
  };
}
