import { hasRole } from '@/lib/helpers/role-utils';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { UpdateUserInput } from '@/lib/validations';

// --- Custom error classes ---

export class UserNotFoundError extends Error {
  constructor(userId: string) {
    super(`User not found: ${userId}`);
    this.name = 'UserNotFoundError';
  }
}

export class UserUpdateError extends Error {
  warning: string;
  constructor(message: string, warning: string) {
    super(message);
    this.name = 'UserUpdateError';
    this.warning = warning;
  }
}

export class UserDeleteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UserDeleteError';
  }
}

export class LastAdminError extends Error {
  constructor() {
    super('Admin verwijderen niet mogelijk, omdat er geen andere admins bestaan.');
    this.name = 'LastAdminError';
  }
}

// --- Types ---

interface CurrentUser {
  role: string[];
  auth_user_id: string;
}

interface UserForDeletion {
  email: string;
  auth_user_id: string | null;
  role: string[];
}

interface UpdateResult {
  user: Record<string, unknown>;
  warning?: string;
}

interface RoleSpecificRecord {
  id: string;
  email: string;
}

// --- User fetch ---

async function fetchCurrentUser(userId: string): Promise<CurrentUser> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('role, auth_user_id')
    .eq('id', userId)
    .single();

  if (error || !data) {
    throw new UserNotFoundError(userId);
  }
  return data as CurrentUser;
}

// --- User update base ---

function buildUserUpdateData(input: UpdateUserInput): Record<string, unknown> {
  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.first_name !== undefined) {
    updateData.first_name = input.first_name;
  }
  if (input.last_name !== undefined) {
    updateData.last_name = input.last_name;
  }
  if (input.status !== undefined) {
    updateData.status = input.status;
  }
  if (input.email !== undefined) {
    updateData.email = input.email;
  }

  return updateData;
}

async function updatePublicUser(
  userId: string,
  input: UpdateUserInput,
): Promise<Record<string, unknown>> {
  const updateData = buildUserUpdateData(input);
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .update(updateData)
    .eq('id', userId)
    .select()
    .single();

  if (error) {
    throw new UserUpdateError('Failed to update user', 'User update failed');
  }
  return data as Record<string, unknown>;
}

// --- Role-specific table updates ---

function buildRoleUpdateData(input: UpdateUserInput): Record<string, unknown> {
  const updateData: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (input.first_name !== undefined) {
    updateData.first_name = input.first_name;
  }
  if (input.last_name !== undefined) {
    updateData.last_name = input.last_name;
  }
  if (input.email !== undefined) {
    updateData.email = input.email;
  }

  return updateData;
}

async function fetchRoleRecord(
  table: string,
  authUserId: string,
): Promise<RoleSpecificRecord | null> {
  const { data, error } = await getSupabaseAdmin()
    .from(table)
    .select('id, email')
    .eq('auth_user_id', authUserId)
    .single();

  if (error || !data) {
    return null;
  }
  return data as RoleSpecificRecord;
}

async function updateRoleTable(params: {
  table: string;
  recordId: string;
  input: UpdateUserInput;
}): Promise<void> {
  const updateData = buildRoleUpdateData(params.input);
  const { error } = await getSupabaseAdmin()
    .from(params.table)
    .update(updateData)
    .eq('id', params.recordId);

  if (error) {
    throw new UserUpdateError(
      `Failed to update ${params.table}`,
      `User updated but ${params.table} table update failed`,
    );
  }
}

async function updateAuthEmail(authUserId: string, newEmail: string): Promise<void> {
  const { error } = await getSupabaseAdmin().auth.admin.updateUserById(authUserId, {
    email: newEmail,
  });

  if (error) {
    throw new UserUpdateError(
      'Failed to update auth email',
      'User updated but auth.users email update failed',
    );
  }
}

async function handleRoleSpecificUpdate(params: {
  table: string;
  roleName: string;
  authUserId: string;
  input: UpdateUserInput;
  updatedUser: Record<string, unknown>;
}): Promise<UpdateResult> {
  const record = await fetchRoleRecord(params.table, params.authUserId);
  if (!record) {
    return {
      user: params.updatedUser,
      warning: `User updated but ${params.roleName} table update failed`,
    };
  }

  const emailChanged = params.input.email && record.email !== params.input.email;

  await updateRoleTable({
    table: params.table,
    recordId: record.id,
    input: params.input,
  });

  if (emailChanged && params.input.email) {
    await updateAuthEmail(params.authUserId, params.input.email);
  }

  return { user: params.updatedUser };
}

// --- Main update function ---

export async function updateUser(userId: string, input: UpdateUserInput): Promise<UpdateResult> {
  const currentUser = await fetchCurrentUser(userId);
  const updatedUser = await updatePublicUser(userId, input);

  if (hasRole(currentUser.role, 'pilgrim')) {
    return handleRoleSpecificUpdate({
      table: 'pilgrims',
      roleName: 'pilgrim',
      authUserId: currentUser.auth_user_id,
      input,
      updatedUser,
    });
  }

  if (hasRole(currentUser.role, 'guide')) {
    return handleRoleSpecificUpdate({
      table: 'guides',
      roleName: 'guide',
      authUserId: currentUser.auth_user_id,
      input,
      updatedUser,
    });
  }

  return { user: updatedUser };
}

// --- Delete: admin count check ---

async function ensureNotLastAdmin(userRole: string[]): Promise<void> {
  if (!hasRole(userRole, 'admin')) {
    return;
  }

  const { count, error } = await getSupabaseAdmin()
    .from('users')
    .select('*', { count: 'exact', head: true })
    .contains('role', ['admin']);

  if (error || count === null || count === undefined) {
    throw new UserDeleteError('Failed to check admin count');
  }

  if (count <= 1) {
    throw new LastAdminError();
  }
}

// --- Delete: storage cleanup ---

async function cleanupUserStorage(authUserId: string): Promise<void> {
  const { userService } = await import('@/lib/database');
  await userService.deletePilgrimStorageFiles(authUserId);
  await userService.deleteGuideStorageFiles(authUserId);
}

// --- Main delete function ---

export async function deleteUser(userId: string): Promise<void> {
  const { data: user, error: fetchError } = await getSupabaseAdmin()
    .from('users')
    .select('email, auth_user_id, role')
    .eq('id', userId)
    .single();

  if (fetchError || !user) {
    throw new UserNotFoundError(userId);
  }

  const typedUser = user as UserForDeletion;

  await ensureNotLastAdmin(typedUser.role);

  if (typedUser.auth_user_id) {
    try {
      await cleanupUserStorage(typedUser.auth_user_id);
    } catch {
      // Storage cleanup is best-effort; continue with deletion
    }
  }

  const { error } = await getSupabaseAdmin().from('users').delete().eq('id', userId);

  if (error) {
    throw new UserDeleteError('Failed to delete user record');
  }
}
