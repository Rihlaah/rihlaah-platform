// Account-creation and activation primitives shared by booking completion
// and organizer actions: finding/creating the auth user and public `users`
// row for a pilgrim, flipping a pilgrim's status, and sending the
// activation email once they're active.

import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { RIHLAAH_LOGIN_APP_ID } from '@/lib/auth/login-app';
import { provisionAccount, ProvisionAccountError } from '@/lib/auth/provision-account';
import { sendBrandedActivationEmail } from '@/lib/email';
import { issueActivationLink } from '@/lib/services/auth/account-activation-service';
import { BookingRpcError } from '@/lib/services/booking/booking-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateDutch } from '@/lib/utils/date-utils';

import type { EmailBranding } from '@/emails/EmailLayout';
import type { AppLogin } from '@/lib/auth/provision-account';
import type { AppOfLogin } from '@/lib/types/app-of-login';

// --- Auth user management ---

/**
 * Card #587: the login of a booked pilgrim comes from the backend function
 * `provision-account` (exact lookup, no usable password on a new login). The
 * public completion flow has no signed-in actor, so `actorAuthUserId` is null.
 * Pass the whole answer on to `ensurePublicUser` (card #817).
 */
export async function provisionPilgrimLogin(
  email: string,
  organizationId: string,
): Promise<AppLogin> {
  try {
    const { authUserId, appId } = await provisionAccount({
      email,
      organizationId,
      role: 'pilgrim',
      actorAuthUserId: null,
    });
    return { authUserId, appId };
  } catch (error) {
    throwIfAppDisabled(error);
    if (error instanceof ProvisionAccountError) {
      throw new BookingRpcError(`Failed to provision the pilgrim login (${error.errorCode})`);
    }
    throw error;
  }
}

// --- Public user management ---

export interface EnsurePublicUserInput {
  /** The login exactly as provisioning returned it. */
  login: AppLogin;
  email: string;
  organizationId: string;
  firstName: string;
  lastName: string;
}

// One auth user owns one users row per organization, so an auth user that
// already has a row at another organization still gets a row here.
//
// Card #817: the login of a company's own app has its own row, found by the login
// only. The row of the same address on the Rihlaah login may be the organizer's
// and keeps its login and its roles.
export async function ensurePublicUser(input: EnsurePublicUserInput): Promise<void> {
  if (input.login.appId === RIHLAAH_LOGIN_APP_ID) {
    await ensureRihlaahUser(input);
    return;
  }
  if (!(await hasUserRowOfLogin(input))) {
    await insertPublicUser(input);
  }
}

async function ensureRihlaahUser(input: EnsurePublicUserInput): Promise<void> {
  const existing = await findRihlaahUserByEmail(input);
  if (!existing) {
    await insertPublicUser(input);
    return;
  }
  if (existing.auth_user_id === null) {
    await linkRowWithoutLogin(existing.id, input.login.authUserId);
    return;
  }
  if (existing.auth_user_id !== input.login.authUserId) {
    warnUsersRowEmailConflict(input);
  }
}

async function hasUserRowOfLogin(input: EnsurePublicUserInput): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id')
    .eq('organization_id', input.organizationId)
    .eq('auth_user_id', input.login.authUserId)
    .limit(1);

  if (error) {
    throw new BookingRpcError(`Failed to check existing user: ${error.message}`);
  }
  return (data ?? []).length > 0;
}

interface ExistingUser {
  id: string;
  auth_user_id: string | null;
}

async function findRihlaahUserByEmail(input: {
  organizationId: string;
  email: string;
}): Promise<ExistingUser | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, auth_user_id')
    .eq('organization_id', input.organizationId)
    .eq('email', input.email)
    .is('login_app_id', null)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new BookingRpcError(`Failed to check existing user: ${error.message}`);
  }
  return data as ExistingUser | null;
}

/** Card #816: a row that has a login keeps it. An address alone never moves it to another login. */
async function linkRowWithoutLogin(userRowId: string, authUserId: string): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('users')
    .update({ auth_user_id: authUserId })
    .eq('id', userRowId)
    .is('auth_user_id', null);

  if (error) {
    throwIfAppDisabled(error);
    throw new BookingRpcError(`Failed to update auth_user_id: ${error.message}`);
  }
}

async function insertPublicUser(input: EnsurePublicUserInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .insert({
      auth_user_id: input.login.authUserId,
      organization_id: input.organizationId,
      email: input.email,
      first_name: input.firstName?.trim() || null,
      last_name: input.lastName?.trim() || null,
      role: ['pilgrim'],
      status: 'active',
    })
    .select()
    .single();

  if (error) {
    await handlePublicUserInsertError(error, input);
  }
}

async function handlePublicUserInsertError(
  error: { code: string; message: string },
  input: EnsurePublicUserInput,
): Promise<void> {
  throwIfAppDisabled(error);
  if (!isUniqueViolation(error)) {
    throw new BookingRpcError(`Failed to create public user: ${error.message}`);
  }
  if (!(await racerStoredUserRow(input))) {
    warnUsersRowEmailConflict(input);
  }
}

async function racerStoredUserRow(input: EnsurePublicUserInput): Promise<boolean> {
  if (input.login.appId === RIHLAAH_LOGIN_APP_ID) {
    return (await findRihlaahUserByEmail(input)) !== null;
  }
  return hasUserRowOfLogin(input);
}

function isUniqueViolation(error: { code: string; message: string }): boolean {
  return (
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('duplicate key')
  );
}

// The address already has a row in the company that this login did not get: it belongs to another
// login, or the lookup missed it. Booking completion must not fail for this, so surface it and go on.
function warnUsersRowEmailConflict(input: EnsurePublicUserInput): void {
  console.warn('[booking-completion] users row not created: email already taken in organization', {
    organizationId: input.organizationId,
    email: input.email,
    authUserId: input.login.authUserId,
  });
}

// --- Pilgrim status ---

export interface UserRecord {
  id: string;
  status: string;
}

export async function findPilgrimUserRecord(input: {
  pilgrimId: string;
  organizationId: string;
}): Promise<UserRecord | null> {
  const supabase = getSupabaseAdmin();
  const { data: pilgrimRecord } = await supabase
    .from('pilgrims')
    .select('auth_user_id')
    .eq('id', input.pilgrimId)
    .single();

  if (!pilgrimRecord?.auth_user_id) {
    return null;
  }

  const { data: userRecord } = await supabase
    .from('users')
    .select('id, status')
    .eq('auth_user_id', pilgrimRecord.auth_user_id)
    .eq('organization_id', input.organizationId)
    .single();

  return userRecord as UserRecord | null;
}

export async function updatePilgrimStatus(userId: string, organizationId: string): Promise<void> {
  const supabase = getSupabaseAdmin();
  await supabase.rpc('update_pilgrim_status_for_user', {
    p_user_id: userId,
    p_organization_id: organizationId,
  });
}

export async function checkUserIsActive(userId: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  const { data } = await supabase.from('users').select('status').eq('id', userId).single();
  return data?.status === 'active';
}

// --- Activation email ---

/** Card #819: who the mail is for, when not a plain Rihlaah login. */
function audienceFields({ app, platformLogin }: { app?: AppOfLogin; platformLogin?: boolean }) {
  return { ...(app ? { app } : {}), ...(platformLogin ? { platformLogin } : {}) };
}

export function buildPilgrimActivationEmailPayload(input: {
  email: string;
  firstName: string | null;
  tripName: string | null;
  tripStartDate?: string | null;
  tripEndDate?: string | null;
  activationLink: string;
  organizationId: string;
  branding: EmailBranding;
  app?: AppOfLogin;
  platformLogin?: boolean;
}): Parameters<typeof sendBrandedActivationEmail>[0] {
  return {
    to: input.email,
    firstName: input.firstName || null,
    tripName: input.tripName || undefined,
    tripStartDate: formatDateDutch(input.tripStartDate ?? null) || undefined,
    tripEndDate: formatDateDutch(input.tripEndDate ?? null) || undefined,
    tripStartDateValue: input.tripStartDate ?? null,
    tripEndDateValue: input.tripEndDate ?? null,
    activationLink: input.activationLink,
    branding: input.branding,
    ccOrganization: true,
    organizationId: input.organizationId,
    isOrganizer: false,
    ...audienceFields(input),
  };
}

// Card #618: the mail carries an /activeren token link (14 days, single use)
// instead of a Supabase recovery link, and an account that can sign in
// already gets no activation mail at all (same rule as the backend cron).
export type ActivationMailOutcome = 'sent' | 'already_activated' | 'no_account_pages' | 'no_link';

async function issueLinkSafely(userId: string) {
  try {
    return await issueActivationLink(userId);
  } catch (error) {
    console.error('[pilgrim-account] activation link failed:', error);
    return null;
  }
}

export async function sendActivationEmail(input: {
  userId: string;
  email: string;
  firstName: string | null;
  tripName: string | null;
  tripStartDate?: string | null;
  tripEndDate?: string | null;
  organizationId: string;
  branding: EmailBranding;
}): Promise<ActivationMailOutcome> {
  const result = await issueLinkSafely(input.userId);
  if (result?.kind === 'already_activated') {
    return 'already_activated';
  }
  if (result?.kind === 'account_pages_missing') {
    return 'no_account_pages';
  }
  if (result?.kind !== 'issued') {
    return 'no_link';
  }

  await sendBrandedActivationEmail(
    buildPilgrimActivationEmailPayload({
      ...input,
      activationLink: result.link,
      app: result.app,
      platformLogin: result.platformLogin,
    }),
  );
  return 'sent';
}
