import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// ---------------------------------------------------------------------------
// Error classes
// ---------------------------------------------------------------------------

export class PilgrimCreationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PilgrimCreationError';
  }
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface PublicUserUpsertParams {
  authUserId: string;
  organizationId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
}

// ---------------------------------------------------------------------------
// Auth user helpers
// ---------------------------------------------------------------------------

async function searchUserByEmail(supabase: SupabaseClient, email: string): Promise<string | null> {
  let page = 0;
  const perPage = 1000;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage,
    });

    if (error) {
      console.error('[pilgrim-creation] Error listing users:', error);
      return null;
    }

    const found = data.users.find((user) => user.email === email);
    if (found) {
      return found.id;
    }
    if (data.users.length < perPage) {
      return null;
    }

    page++;
  }
}

const PASSWORD_RADIX = 36;
const PASSWORD_SUFFIX_LENGTH = -12;

async function createAuthUser(supabase: SupabaseClient, email: string): Promise<string> {
  const randomPassword = `Temp${Math.random().toString(PASSWORD_RADIX).slice(PASSWORD_SUFFIX_LENGTH)}!`;

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: randomPassword,
    email_confirm: true,
  });

  if (!error && data.user?.id) {
    return data.user.id;
  }

  if (isAlreadyExistsError(error)) {
    return retryFindUserByEmail(supabase, email);
  }

  throw new PilgrimCreationError(`Failed to create auth user: ${error?.message}`);
}

function isAlreadyExistsError(error: unknown): boolean {
  if (!error || typeof error !== 'object') {
    return false;
  }
  const message = (error as { message?: string }).message ?? '';
  return (
    message.includes('already exists') ||
    message.includes('already registered') ||
    message.includes('User already registered')
  );
}

async function retryFindUserByEmail(supabase: SupabaseClient, email: string): Promise<string> {
  const userId = await searchUserByEmail(supabase, email);
  if (userId) {
    return userId;
  }
  throw new PilgrimCreationError(`User already exists but could not be found: ${email}`);
}

/**
 * Find an existing auth user by email, or create one.
 */
export async function findOrCreateAuthUser(email: string): Promise<string> {
  const supabase = getSupabaseAdmin();

  const existingId = await searchUserByEmail(supabase, email);
  if (existingId) {
    return existingId;
  }

  return createAuthUser(supabase, email);
}

// ---------------------------------------------------------------------------
// Public user helpers
// ---------------------------------------------------------------------------

async function findExistingPublicUser(
  supabase: SupabaseClient,
  organizationId: string,
  email: string,
): Promise<{ id: string; auth_user_id: string | null } | null> {
  const { data, error } = await supabase
    .from('users')
    .select('id, auth_user_id')
    .eq('organization_id', organizationId)
    .eq('email', email)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new PilgrimCreationError(`Failed to check existing user: ${error.message}`);
  }

  return data ?? null;
}

interface UpdateAuthUserParams {
  supabase: SupabaseClient;
  userId: string;
  currentAuthId: string | null;
  newAuthId: string;
}

async function updateAuthUserIdIfNeeded(params: UpdateAuthUserParams): Promise<void> {
  if (params.currentAuthId === params.newAuthId) {
    return;
  }

  const { error } = await params.supabase
    .from('users')
    .update({ auth_user_id: params.newAuthId })
    .eq('id', params.userId);

  if (error) {
    throw new PilgrimCreationError(`Failed to update auth_user_id: ${error.message}`);
  }
}

async function isAuthUserIdTaken(supabase: SupabaseClient, authUserId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from('users')
    .select('id')
    .eq('auth_user_id', authUserId)
    .maybeSingle();

  if (error && error.code !== 'PGRST116') {
    throw new PilgrimCreationError(`Failed to check auth_user_id: ${error.message}`);
  }

  return !!data;
}

async function insertPublicUser(
  supabase: SupabaseClient,
  params: PublicUserUpsertParams,
): Promise<void> {
  const { error } = await supabase
    .from('users')
    .insert({
      auth_user_id: params.authUserId,
      organization_id: params.organizationId,
      email: params.email,
      first_name: params.firstName,
      last_name: params.lastName,
      role: ['pilgrim'],
      status: 'active',
    })
    .select()
    .single();

  if (!error) {
    return;
  }

  if (isDuplicateKeyError(error)) {
    await handleRaceConditionFallback(supabase, params);
    return;
  }

  throw new PilgrimCreationError(`Failed to create public user: ${error.message}`);
}

function isDuplicateKeyError(error: { code?: string; message?: string }): boolean {
  return (
    error.code === '23505' ||
    (error.message?.includes('unique_user_email_per_org') ?? false) ||
    (error.message?.includes('duplicate key') ?? false)
  );
}

async function handleRaceConditionFallback(
  supabase: SupabaseClient,
  params: PublicUserUpsertParams,
): Promise<void> {
  const found = await findExistingPublicUser(supabase, params.organizationId, params.email);

  if (!found) {
    throw new PilgrimCreationError(
      `Race condition: user not found after duplicate key for ${params.email}`,
    );
  }
}

/**
 * Ensure a public user record exists for the given email + organization.
 * Creates or updates as needed.
 */
export async function upsertPublicUser(params: PublicUserUpsertParams): Promise<void> {
  const supabase = getSupabaseAdmin();

  const existing = await findExistingPublicUser(supabase, params.organizationId, params.email);

  if (existing) {
    await updateAuthUserIdIfNeeded({
      supabase,
      userId: existing.id,
      currentAuthId: existing.auth_user_id,
      newAuthId: params.authUserId,
    });
    return;
  }

  const taken = await isAuthUserIdTaken(supabase, params.authUserId);
  if (taken) {
    return;
  } // Can't create due to unique constraint; proceed silently

  await insertPublicUser(supabase, params);
}
