import { getSupabaseAdmin } from '@/lib/supabase/admin';

interface AuthUserSearchResult {
  authUserId: string | null;
  isNewUser: boolean;
  shouldSendActivation: boolean;
}

async function searchAuthUsersByPage(
  email: string,
  page: number,
  perPage: number,
): Promise<{ found: AuthUserSearchResult | null; hasMore: boolean }> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });

  if (error) {
    console.error('[auth-user-finder] Error listing users:', error);
    return { found: null, hasMore: false };
  }

  const match = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());

  if (match) {
    return {
      found: {
        authUserId: match.id,
        isNewUser: false,
        shouldSendActivation: !match.last_sign_in_at,
      },
      hasMore: false,
    };
  }

  return { found: null, hasMore: data.users.length >= perPage };
}

export async function findAuthUserByEmail(email: string): Promise<AuthUserSearchResult> {
  const perPage = 1000;
  let page = 0;

  while (true) {
    const { found, hasMore } = await searchAuthUsersByPage(email, page, perPage);
    if (found) {
      return found;
    }
    if (!hasMore) {
      break;
    }
    page++;
  }

  return { authUserId: null, isNewUser: true, shouldSendActivation: true };
}

export async function createAuthUser(email: string): Promise<string> {
  const supabase = getSupabaseAdmin();
  const randomPassword = crypto.randomUUID();

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: randomPassword,
    email_confirm: true,
  });

  if (error) {
    if (error.message.includes('already exists')) {
      throw new Error('Er bestaat al een gebruiker met dit e-mailadres (auth sync error).');
    }
    throw new Error(`Fout bij het aanmaken van gebruiker: ${error.message}`);
  }

  if (!data?.user?.id) {
    throw new Error('Geen user ID ontvangen na aanmaken van auth user.');
  }

  return data.user.id;
}
