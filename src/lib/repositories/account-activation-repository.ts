import { getSupabaseAdmin } from '@/lib/supabase/admin';

// account_activation_tokens and the reads behind "is this account activated"
// (card #618). Service role only: the token table has RLS on and no client
// policies (backend migration 20261126162702). Issuing goes through the
// backend's SECURITY DEFINER RPC, which revokes the user's open token and
// stores the new hash in one statement, exactly like resend-activation.

export interface ActivationSubject {
  id: string;
  auth_user_id: string | null;
  organization_id: string | null;
  last_login: string | null;
  /** The app of the login (a trigger keeps it equal); null or absent: Rihlaah. */
  login_app_id?: string | null;
}

const SUBJECT_COLUMNS = 'id, auth_user_id, organization_id, last_login, login_app_id';

export async function findActivationSubjectById(userId: string): Promise<ActivationSubject | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select(SUBJECT_COLUMNS)
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    throw new Error(`activation subject lookup failed: ${error.code}`);
  }
  return (data as ActivationSubject | null) ?? null;
}

export async function findActivationSubjectByAuthUser(
  authUserId: string,
  organizationId: string,
): Promise<ActivationSubject | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select(SUBJECT_COLUMNS)
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .limit(1);
  if (error) {
    throw new Error(`activation subject lookup failed: ${error.code}`);
  }
  return ((data ?? [])[0] as ActivationSubject | undefined) ?? null;
}

export async function hasAuthUserSignedIn(authUserId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin().auth.admin.getUserById(authUserId);
  if (error) {
    throw new Error(`auth user lookup failed: ${error.status ?? 'unknown'}`);
  }
  return Boolean(data.user?.last_sign_in_at);
}

/** True when any users row of this auth user consumed an activation token. */
export async function hasUsedActivationToken(authUserId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('account_activation_tokens')
    .select('id, users!inner(auth_user_id)')
    .eq('users.auth_user_id', authUserId)
    .not('used_at', 'is', null)
    .limit(1);
  if (error) {
    throw new Error(`used activation token lookup failed: ${error.code}`);
  }
  return (data ?? []).length > 0;
}

/** Revokes the user's open tokens and stores the new hash; returns the expiry. */
export async function storeActivationTokenHash(
  userId: string,
  tokenHash: string,
): Promise<{ expiresAt: string }> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_issue_account_activation_token', {
    p_user_id: userId,
    p_token_hash: tokenHash,
  });
  const row = (Array.isArray(data) ? data[0] : data) as { expires_at?: string } | null;
  if (error || !row?.expires_at) {
    throw new Error(`activation token issue failed: ${error?.code ?? 'no row'}`);
  }
  return { expiresAt: row.expires_at };
}
