// Account creation shared by booking completion and organizer actions: finding or creating the
// auth user and the public `users` row of a pilgrim. Switching the account on and mailing it is
// the access rule's (services/app-access).

import { throwIfAppDisabled } from '@/lib/auth/app-disabled';
import { RIHLAAH_LOGIN_APP_ID } from '@/lib/auth/login-app';
import { provisionAccount, ProvisionAccountError } from '@/lib/auth/provision-account';
import { BookingRpcError } from '@/lib/services/booking/booking-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { AppLogin } from '@/lib/auth/provision-account';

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
      // Off until the access rule grants a trip (card #826).
      status: 'inactive',
      deactivated_reason: 'no_app_access',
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
