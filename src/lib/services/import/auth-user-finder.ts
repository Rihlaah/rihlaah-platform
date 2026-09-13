import { getSupabaseAdmin } from '@/lib/supabase/admin';

const IMPORTED_USER_PLACEHOLDER_PASSWORD = 'TempPassword123!';

function isDuplicateAuthError(message: string): boolean {
  return message.includes('already exists') || message.includes('already registered');
}

async function listAuthUsers(): Promise<Array<{ id: string; email?: string }>> {
  const { data } = await getSupabaseAdmin().auth.admin.listUsers();
  return data?.users ?? [];
}

async function lookupAuthUserIdByEmail(email: string): Promise<string | null> {
  const users = await listAuthUsers();
  const match = users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
  return match?.id ?? null;
}

async function tryCreateAuthUser(email: string): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin().auth.admin.createUser({
    email,
    password: IMPORTED_USER_PLACEHOLDER_PASSWORD,
    email_confirm: true,
  });
  if (error) {
    if (isDuplicateAuthError(error.message)) {
      return null;
    }
    throw new Error(`Auth user creation failed for ${email}: ${error.message}`);
  }
  return data.user.id;
}

export async function findOrCreateAuthUserId(email: string): Promise<string> {
  const created = await tryCreateAuthUser(email);
  if (created) {
    return created;
  }
  const existing = await lookupAuthUserIdByEmail(email);
  if (!existing) {
    throw new Error(`Auth user ${email} reported as duplicate but could not be located`);
  }
  return existing;
}
