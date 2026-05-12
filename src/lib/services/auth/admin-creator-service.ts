import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { CreateAdminInput } from '@/lib/validations';

interface AdminCreationResult {
  success: boolean;
  user?: { id: string; email: string; role: string[]; status: string };
  error?: string;
  status: number;
}

export async function createAdminUser(input: CreateAdminInput): Promise<AdminCreationResult> {
  const supabase = getSupabaseAdmin();
  const authResult = await createAdminAuthUser(supabase, input);

  if (!authResult.success) {
    return authResult;
  }

  return createAdminPublicRecord(supabase, authResult.userId!, input);
}

async function createAdminAuthUser(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  input: CreateAdminInput,
): Promise<{ success: boolean; userId?: string; error?: string; status: number }> {
  const { data, error } = await supabase.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      first_name: input.first_name || 'Admin',
      last_name: input.last_name || 'User',
    },
  });

  if (error) {
    return { success: false, error: error.message, status: 400 };
  }

  if (!data.user) {
    return { success: false, error: 'Failed to create auth user', status: 500 };
  }

  return { success: true, userId: data.user.id, status: 200 };
}

async function createAdminPublicRecord(
  supabase: ReturnType<typeof getSupabaseAdmin>,
  authUserId: string,
  input: CreateAdminInput,
): Promise<AdminCreationResult> {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('users')
    .insert({
      auth_user_id: authUserId,
      email: input.email,
      first_name: input.first_name || 'Admin',
      last_name: input.last_name || 'User',
      role: ['admin'],
      status: 'active',
      created_by: null,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  if (error) {
    await supabase.auth.admin.deleteUser(authUserId);
    return { success: false, error: error.message, status: 400 };
  }

  return {
    success: true,
    status: 200,
    user: { id: data.id, email: data.email, role: data.role, status: data.status },
  };
}
