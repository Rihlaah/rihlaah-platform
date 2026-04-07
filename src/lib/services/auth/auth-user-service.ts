import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { User } from '@supabase/supabase-js';

const MAX_USERS_PER_PAGE = 1000;

export async function findUserByEmail(email: string): Promise<User | null> {
  const supabase = getSupabaseAdmin();
  let page = 0;

  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: MAX_USERS_PER_PAGE,
    });

    if (error) {
      return null;
    }

    const found = data.users.find((user) => user.email === email);
    if (found) {
      return found;
    }

    if (data.users.length < MAX_USERS_PER_PAGE) {
      return null;
    }

    page++;
  }
}

interface CreateAuthUserOptions {
  email: string;
  password: string;
  emailConfirm?: boolean;
  userMetadata?: Record<string, string>;
}

interface CreateAuthUserResult {
  success: boolean;
  userId?: string;
  wasAlreadyCreated?: boolean;
  error?: string;
}

export async function createAuthUser(
  options: CreateAuthUserOptions,
): Promise<CreateAuthUserResult> {
  const supabase = getSupabaseAdmin();

  const existingUser = await findUserByEmail(options.email);
  if (existingUser) {
    return { success: true, userId: existingUser.id, wasAlreadyCreated: true };
  }

  return attemptCreateUser(supabase, options);
}

async function attemptCreateUser(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  options: CreateAuthUserOptions,
): Promise<CreateAuthUserResult> {
  const { data, error } = await supabase.auth.admin.createUser({
    email: options.email,
    password: options.password,
    email_confirm: options.emailConfirm ?? true,
    user_metadata: options.userMetadata,
  });

  if (error) {
    return handleCreateError(error, options.email);
  }

  if (!data.user?.id) {
    return { success: false, error: 'No user ID returned' };
  }

  return { success: true, userId: data.user.id, wasAlreadyCreated: false };
}

async function handleCreateError(
  error: { message: string },
  email: string,
): Promise<CreateAuthUserResult> {
  const isAlreadyExists =
    error.message.includes('already exists') || error.message.includes('already registered');

  if (!isAlreadyExists) {
    return { success: false, error: error.message };
  }

  const existingUser = await findUserByEmail(email);
  if (existingUser) {
    return { success: true, userId: existingUser.id, wasAlreadyCreated: true };
  }

  return { success: false, error: error.message };
}

export async function deleteAuthUser(
  userId: string,
): Promise<{ success: boolean; error?: string }> {
  const supabase = getSupabaseAdmin();
  const { error } = await supabase.auth.admin.deleteUser(userId);

  if (error) {
    return { success: false, error: error.message };
  }

  return { success: true };
}
