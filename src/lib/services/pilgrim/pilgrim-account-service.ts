// Account-creation and activation primitives shared by booking completion
// and organizer actions: finding/creating the auth user and public `users`
// row for a pilgrim, flipping a pilgrim's status, and sending the
// activation email once they're active.

import { sendBrandedActivationEmail } from '@/lib/email';
import { issueActivationLink } from '@/lib/services/auth/account-activation-service';
import { BookingRpcError } from '@/lib/services/booking/booking-errors';
import { getSupabaseAdmin } from '@/lib/supabase/admin';
import { formatDateDutch } from '@/lib/utils/date-utils';

import type { EmailBranding } from '@/emails/EmailLayout';

// --- Auth user management ---

export async function findOrCreateAuthUser(
  email: string,
  prefetchedAuthId: string | null,
): Promise<string> {
  if (prefetchedAuthId) {
    return prefetchedAuthId;
  }
  const existingId = await findAuthUserByEmail(email);
  if (existingId) {
    return existingId;
  }
  return createAuthUser(email);
}

export async function findAuthUserByEmail(email: string): Promise<string | null> {
  const fastMatch = await findAuthUserIdViaUsersTable(email);
  if (fastMatch) {
    return fastMatch;
  }
  const slowMatch = await findAuthUserBySlowScan(email);
  if (slowMatch) {
    return slowMatch;
  }
  return findAuthUserViaMagicLink(email);
}

async function findAuthUserViaMagicLink(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (error || !data?.user?.id) {
    return null;
  }
  return data.user.id;
}

async function findAuthUserIdViaUsersTable(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('auth_user_id')
    .ilike('email', email)
    .not('auth_user_id', 'is', null)
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  return (data.auth_user_id as string) || null;
}

async function findAuthUserBySlowScan(email: string): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  const target = email.toLowerCase();
  const perPage = 1000;
  let page = 1;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) {
      break;
    }

    const found = data.users.find((user) => (user.email || '').toLowerCase() === target);
    if (found) {
      return found.id;
    }
    if (data.users.length < perPage) {
      break;
    }
    page++;
  }
  return null;
}

export async function createAuthUser(email: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const RADIX_BASE_36 = 36;
  const PASSWORD_SUFFIX_LENGTH = -12;
  const password = `Temp${Math.random().toString(RADIX_BASE_36).slice(PASSWORD_SUFFIX_LENGTH)}!`;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error) {
    return handleAuthUserCreationError(error, email);
  }
  if (!data.user?.id) {
    throw new BookingRpcError('No user ID returned from auth user creation');
  }
  return data.user.id;
}

async function handleAuthUserCreationError(
  error: { message: string },
  email: string,
): Promise<string> {
  const isAlreadyExists =
    error.message.includes('already exists') ||
    error.message.includes('already registered') ||
    error.message.includes('User already registered');

  if (isAlreadyExists) {
    const retryId = await findAuthUserByEmail(email);
    if (retryId) {
      return retryId;
    }
  }
  throw new BookingRpcError(`Failed to create auth user: ${error.message}`);
}

// --- Public user management ---

export interface EnsurePublicUserInput {
  authUserId: string;
  email: string;
  organizationId: string;
  firstName: string;
  lastName: string;
}

// One auth user owns one users row per organization, so an auth user that
// already has a row at another organization still gets a row here.
export async function ensurePublicUser(input: EnsurePublicUserInput): Promise<void> {
  const existing = await findExistingPublicUser({
    organizationId: input.organizationId,
    email: input.email,
  });

  if (existing) {
    await updateAuthUserIdIfNeeded({
      existingUserId: existing.id,
      existingAuthId: existing.auth_user_id,
      newAuthId: input.authUserId,
    });
    return;
  }

  await insertPublicUser(input);
}

interface ExistingUser {
  id: string;
  auth_user_id: string | null;
}

async function findExistingPublicUser(input: {
  organizationId: string;
  email: string;
}): Promise<ExistingUser | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('users')
    .select('id, auth_user_id')
    .eq('organization_id', input.organizationId)
    .eq('email', input.email)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new BookingRpcError(`Failed to check existing user: ${error.message}`);
  }
  return data as ExistingUser | null;
}

async function updateAuthUserIdIfNeeded(input: {
  existingUserId: string;
  existingAuthId: string | null;
  newAuthId: string;
}): Promise<void> {
  if (input.existingAuthId === input.newAuthId) {
    return;
  }

  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .update({ auth_user_id: input.newAuthId })
    .eq('id', input.existingUserId);

  if (error) {
    throw new BookingRpcError(`Failed to update auth_user_id: ${error.message}`);
  }
}

async function insertPublicUser(input: EnsurePublicUserInput): Promise<void> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase
    .from('users')
    .insert({
      auth_user_id: input.authUserId,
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
  if (!isUniqueViolation(error)) {
    throw new BookingRpcError(`Failed to create public user: ${error.message}`);
  }
  const found = await findExistingPublicUser({
    organizationId: input.organizationId,
    email: input.email,
  });
  if (!found) {
    warnUsersRowEmailConflict(input);
  }
}

function isUniqueViolation(error: { code: string; message: string }): boolean {
  return (
    error.code === '23505' ||
    error.message.includes('unique_user_email_per_org') ||
    error.message.includes('duplicate key')
  );
}

// The (organization_id, lower(email)) index holds a row the exact-case lookup
// missed. Booking completion must not fail for this, so surface it and go on.
function warnUsersRowEmailConflict(input: EnsurePublicUserInput): void {
  console.warn('[booking-completion] users row not created: email already taken in organization', {
    organizationId: input.organizationId,
    email: input.email,
    authUserId: input.authUserId,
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

export function buildPilgrimActivationEmailPayload(input: {
  email: string;
  firstName: string;
  tripName: string;
  tripStartDate?: string | null;
  tripEndDate?: string | null;
  activationLink: string;
  organizationId: string;
  branding: EmailBranding;
}): Parameters<typeof sendBrandedActivationEmail>[0] {
  return {
    to: input.email,
    firstName: input.firstName || 'Beste klant',
    tripName: input.tripName,
    tripStartDate: formatDateDutch(input.tripStartDate ?? null) || undefined,
    tripEndDate: formatDateDutch(input.tripEndDate ?? null) || undefined,
    activationLink: input.activationLink,
    branding: input.branding,
    ccOrganization: true,
    organizationId: input.organizationId,
    isOrganizer: false,
  };
}

// Card #618: the mail carries an /activeren token link (14 days, single use)
// instead of a Supabase recovery link, and an account that can sign in
// already gets no activation mail at all (same rule as the backend cron).
export type ActivationMailOutcome = 'sent' | 'already_activated' | 'no_link';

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
  firstName: string;
  tripName: string;
  tripStartDate?: string | null;
  tripEndDate?: string | null;
  organizationId: string;
  branding: EmailBranding;
}): Promise<ActivationMailOutcome> {
  const result = await issueLinkSafely(input.userId);
  if (result?.kind === 'already_activated') {
    return 'already_activated';
  }
  if (result?.kind !== 'issued') {
    return 'no_link';
  }

  await sendBrandedActivationEmail(
    buildPilgrimActivationEmailPayload({ ...input, activationLink: result.link }),
  );
  return 'sent';
}
