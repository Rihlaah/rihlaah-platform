// Organizer action: turns a dependent pilgrim (booked under the main booker's
// account) into an independent one with its own auth account, email and
// mobile number, then starts its app access like booking completion does.

import { APP_DISABLED_CODE, isAppDisabled } from '@/lib/auth/app-disabled';
import { provisionAccount } from '@/lib/auth/provision-account';
import { sendAlert } from '@/lib/monitoring/alert';
import { getsStartMail, startAppAccessOfPilgrim } from '@/lib/services/app-access/start-app-access';
import { fetchPilgrim } from '@/lib/services/pilgrim/passport-update-link-service';
import { ensurePublicUser } from '@/lib/services/pilgrim/pilgrim-account-service';
import { assertOrgMembership, OrgAccessError } from '@/lib/services/trip/trip-auth-guard';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { formatDateDutch } from '@/lib/utils/date-utils';
import { makeIndependentSchema } from '@/lib/validations/pilgrim.schema';

import type { PilgrimRecord } from '@/lib/services/pilgrim/passport-update-link-service';
import type { PilgrimAppStatus } from '@/lib/types/app-access';
import type { MakeIndependentInput } from '@/lib/validations/pilgrim.schema';

// --- Types ---

export interface MakeIndependentResult {
  success: boolean;
  message: string;
}

export interface MakeIndependentRequest {
  email: string;
  mobile: string;
  countryCode?: string;
}

interface ProvisionedAccount {
  authUserId: string;
  createdAuthUser: boolean;
}

interface OwnBookingRow {
  booking_id: string;
  type: string;
}

// --- Messages ---

const PILGRIM_NOT_FOUND_MESSAGE = 'Pelgrim niet gevonden.';
const NOT_DEPENDENT_MESSAGE = 'Deze pelgrim is geen afhankelijke pelgrim.';
const EMAIL_IN_USE_MESSAGE = 'Dit e-mailadres is al in gebruik binnen de organisatie.';
const GENERIC_ERROR_MESSAGE = 'Gebruikersaccount aanmaken is mislukt. Probeer het later opnieuw.';
const APP_DISABLED_MESSAGE =
  'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
const SUCCESS_PREFIX = 'De pelgrim is onafhankelijk gemaakt.';
const START_MAIL_DELAYED_MESSAGE = `${SUCCESS_PREFIX} De startmail voor de app kon nu niet worden verstuurd; dat wordt vannacht opnieuw geprobeerd.`;

const RPC_ERROR_MESSAGES: Record<string, string> = {
  NOT_DEPENDENT: NOT_DEPENDENT_MESSAGE,
  EMAIL_IN_USE: EMAIL_IN_USE_MESSAGE,
  AUTH_USER_IN_USE: 'Dit account is al gekoppeld aan een andere pelgrim in deze organisatie.',
  [APP_DISABLED_CODE]: APP_DISABLED_MESSAGE,
  FORBIDDEN: 'Je hebt geen toegang tot deze pelgrim.',
  PILGRIM_NOT_FOUND: PILGRIM_NOT_FOUND_MESSAGE,
};

function failure(message: string): MakeIndependentResult {
  return { success: false, message };
}

// --- Pre-checks (admin client, before any account is created) ---

async function fetchPilgrimAuthUserId(pilgrimId: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', pilgrimId)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to load pilgrim auth_user_id: ${error.message}`);
  }
  return (data as { auth_user_id: string | null } | null)?.auth_user_id ?? null;
}

async function fetchOwnBookingRows(pilgrimId: string): Promise<OwnBookingRow[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('booking_id, type')
    .eq('pilgrim_id', pilgrimId);
  if (error) {
    throw new Error(`Failed to load booking_pilgrims rows: ${error.message}`);
  }
  return (data as OwnBookingRow[] | null) ?? [];
}

async function fetchMainBookerPilgrimIds(bookingIds: string[]): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('booking_pilgrims')
    .select('pilgrim_id')
    .in('booking_id', bookingIds)
    .eq('type', 'main');
  if (error) {
    throw new Error(`Failed to load main booker rows: ${error.message}`);
  }
  return ((data as { pilgrim_id: string | null }[] | null) ?? [])
    .map((row) => row.pilgrim_id)
    .filter((pilgrimId): pilgrimId is string => Boolean(pilgrimId));
}

async function fetchAuthUserIdsOfPilgrims(pilgrimIds: string[]): Promise<string[]> {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('auth_user_id')
    .in('id', pilgrimIds);
  if (error) {
    throw new Error(`Failed to load main booker auth_user_id: ${error.message}`);
  }
  return ((data as { auth_user_id: string | null }[] | null) ?? [])
    .map((row) => row.auth_user_id)
    .filter((authUserId): authUserId is string => Boolean(authUserId));
}

async function sharesAuthUserWithMainBooker(
  ownAuthUserId: string,
  ownRows: OwnBookingRow[],
): Promise<boolean> {
  if (ownRows.length === 0) {
    return false;
  }
  const mainBookerIds = await fetchMainBookerPilgrimIds(ownRows.map((row) => row.booking_id));
  if (mainBookerIds.length === 0) {
    return false;
  }
  const mainAuthUserIds = await fetchAuthUserIdsOfPilgrims(mainBookerIds);
  return mainAuthUserIds.includes(ownAuthUserId);
}

// Mirrors the dependent test of pilgrimService.getDependentInfo with the
// admin client: never a main booker, and either unclaimed (no auth user) or
// sharing the main booker's auth user.
async function isDependentPilgrim(pilgrimId: string): Promise<boolean> {
  const [ownAuthUserId, ownRows] = await Promise.all([
    fetchPilgrimAuthUserId(pilgrimId),
    fetchOwnBookingRows(pilgrimId),
  ]);
  if (ownRows.some((row) => row.type === 'main')) {
    return false;
  }
  if (!ownAuthUserId) {
    return true;
  }
  return sharesAuthUserWithMainBooker(ownAuthUserId, ownRows);
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

async function isEmailTakenInOrganization(request: MakeIndependentInput, organizationId: string) {
  const { data, error } = await getSupabaseAdmin()
    .from('pilgrims')
    .select('id')
    .eq('organization_id', organizationId)
    .ilike('email', escapeLikePattern(request.email))
    .neq('id', request.pilgrimId)
    .limit(1);
  if (error) {
    throw new Error(`Failed to check pilgrim email: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

async function findPrecheckFailure(
  request: MakeIndependentInput,
  organizationId: string,
): Promise<string | null> {
  if (!(await isDependentPilgrim(request.pilgrimId))) {
    return NOT_DEPENDENT_MESSAGE;
  }
  if (await isEmailTakenInOrganization(request, organizationId)) {
    return EMAIL_IN_USE_MESSAGE;
  }
  return null;
}

// --- Account + relink ---

interface ProvisionRequest {
  pilgrim: PilgrimRecord;
  email: string;
  actorAuthUserId: string;
}

// Card #587: the login comes from the backend function (exact lookup, no
// usable password on a new login, owner notice when it joins this org).
async function provisionOwnAccount({
  pilgrim,
  email,
  actorAuthUserId,
}: ProvisionRequest): Promise<ProvisionedAccount> {
  const { authUserId, appId, created } = await provisionAccount({
    email,
    organizationId: pilgrim.organization_id,
    role: 'pilgrim',
    actorAuthUserId,
  });
  await ensurePublicUser({
    login: { authUserId, appId },
    email,
    organizationId: pilgrim.organization_id,
    firstName: pilgrim.first_name ?? '',
    lastName: pilgrim.last_name ?? '',
  });
  return { authUserId, createdAuthUser: created };
}

// Runs as the organizer: the RPC authorizes via auth.uid() in its body.
async function relinkPilgrim(
  request: MakeIndependentInput,
  authUserId: string,
): Promise<string | null> {
  const client = await createSupabaseServerClient();
  const { error } = await client.rpc('rpc_make_pilgrim_independent', {
    p_pilgrim_id: request.pilgrimId,
    p_auth_user_id: authUserId,
    p_email: request.email,
    p_mobile: request.mobile,
    p_country_code: request.countryCode,
  });
  if (!error) {
    return null;
  }
  return isAppDisabled(error) ? APP_DISABLED_CODE : error.message || GENERIC_ERROR_MESSAGE;
}

function mapRpcErrorMessage(rpcErrorMessage: string): string {
  const matchedCode = Object.keys(RPC_ERROR_MESSAGES).find((code) =>
    rpcErrorMessage.includes(code),
  );
  return matchedCode ? RPC_ERROR_MESSAGES[matchedCode] : GENERIC_ERROR_MESSAGE;
}

// The users row cascades from auth.users, so deleting the auth user undoes
// everything provisionOwnAccount created. Only a login made by this request.
async function handleRelinkFailure(
  rpcErrorMessage: string,
  account: ProvisionedAccount,
): Promise<MakeIndependentResult> {
  console.error('[make-independent] rpc failed:', rpcErrorMessage);
  if (account.createdAuthUser) {
    const { error } = await getSupabaseAdmin().auth.admin.deleteUser(account.authUserId);
    if (error) {
      console.error('[make-independent] failed to delete new auth user:', error.message);
    }
  }
  return failure(mapRpcErrorMessage(rpcErrorMessage));
}

// --- App access ---

interface AccessContext {
  pilgrimId: string;
  organizationId: string;
  email: string;
}

/** Why the start mail does not go out now, from the first trip that can still give access. */
function describePendingInvitation(statuses: PilgrimAppStatus[]): string {
  const { accessFrom } = statuses.find(({ reason }) => reason === 'too_early') ?? {};
  if (accessFrom) {
    return `${SUCCESS_PREFIX} De uitnodiging wordt verstuurd vanaf ${formatDateDutch(accessFrom)}.`;
  }
  if (statuses.some(({ reason }) => reason === 'deposit_open')) {
    return `${SUCCESS_PREFIX} De uitnodiging volgt zodra de aanbetaling is voldaan.`;
  }
  return `${SUCCESS_PREFIX} De uitnodiging volgt zodra de pelgrim toegang heeft tot een reis.`;
}

async function startAccess({ pilgrimId, organizationId, email }: AccessContext): Promise<string> {
  const { statuses, withoutAccountPages } = await startAppAccessOfPilgrim(
    organizationId,
    pilgrimId,
  );
  if (withoutAccountPages.has(pilgrimId)) {
    return `${SUCCESS_PREFIX} Er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.`;
  }
  return statuses.some(getsStartMail)
    ? `${SUCCESS_PREFIX} De startmail voor de app wordt verstuurd naar ${email}.`
    : describePendingInvitation(statuses);
}

// The pilgrim is already relinked at this point, so a failed start must not
// read as a failed action: a retry would hit NOT_DEPENDENT.
async function startAccessOrExplain(context: AccessContext): Promise<string> {
  try {
    return await startAccess(context);
  } catch (error) {
    console.error('[make-independent] starting the app access failed after relink:', error);
    void sendAlert({
      severity: 'P3',
      eventKey: 'actions.make-pilgrim-independent.activation-failed',
      title: 'Pilgrim relinked but the start mail was not started',
      context: { pilgrimId: context.pilgrimId },
    });
    return START_MAIL_DELAYED_MESSAGE;
  }
}

// --- Orchestration ---

async function runMakeIndependent(request: MakeIndependentInput): Promise<MakeIndependentResult> {
  const pilgrim = await fetchPilgrim(request.pilgrimId);
  if (!pilgrim) {
    return failure(PILGRIM_NOT_FOUND_MESSAGE);
  }
  const actor = await assertOrgMembership(pilgrim.organization_id);
  const precheckFailure = await findPrecheckFailure(request, pilgrim.organization_id);
  if (precheckFailure) {
    return failure(precheckFailure);
  }
  return linkOwnAccount(request, {
    pilgrim,
    email: request.email,
    actorAuthUserId: actor.authUserId,
  });
}

async function linkOwnAccount(
  request: MakeIndependentInput,
  provisionRequest: ProvisionRequest,
): Promise<MakeIndependentResult> {
  const { pilgrim } = provisionRequest;
  const account = await provisionOwnAccount(provisionRequest);
  const rpcErrorMessage = await relinkPilgrim(request, account.authUserId);
  if (rpcErrorMessage !== null) {
    return handleRelinkFailure(rpcErrorMessage, account);
  }
  const message = await startAccessOrExplain({
    pilgrimId: request.pilgrimId,
    organizationId: pilgrim.organization_id,
    email: request.email,
  });
  return { success: true, message };
}

function handleUnexpectedError(error: unknown, pilgrimId: string): MakeIndependentResult {
  if (error instanceof OrgAccessError) {
    throw error;
  }
  if (isAppDisabled(error)) {
    return failure(APP_DISABLED_MESSAGE);
  }
  console.error('[make-independent] failed:', error);
  void sendAlert({
    severity: 'P3',
    eventKey: 'actions.make-pilgrim-independent.unhandled',
    title: 'Unhandled error making a pilgrim independent',
    context: { pilgrimId },
  });
  return failure(GENERIC_ERROR_MESSAGE);
}

/**
 * Organizer-facing: gives a dependent pilgrim its own account, email and
 * mobile number. Throws `OrgAccessError` when the caller is not in the
 * pilgrim's organization; every other failure maps to a Dutch message.
 */
export async function makePilgrimIndependent(
  pilgrimId: string,
  input: MakeIndependentRequest,
): Promise<MakeIndependentResult> {
  const parsed = makeIndependentSchema.safeParse({ pilgrimId, ...input });
  if (!parsed.success) {
    return failure(parsed.error.issues[0]?.message ?? GENERIC_ERROR_MESSAGE);
  }
  try {
    return await runMakeIndependent(parsed.data);
  } catch (error) {
    return handleUnexpectedError(error, pilgrimId);
  }
}
