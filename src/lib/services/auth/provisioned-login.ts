import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { ProvisionedAccount } from '@/lib/auth/provision-account';

/**
 * Card #587 helpers for the server calls that add a person with a login.
 * A login is only ever removed when this very request created it: an existing
 * login belongs to someone else (often in another organization).
 */

/** A row of the caller's own organization already holds this address. */
export class AccountRowConflictError extends Error {
  readonly publicMessage: string;

  constructor(publicMessage: string) {
    super(publicMessage);
    this.name = 'AccountRowConflictError';
    this.publicMessage = publicMessage;
  }
}

export function isUniqueViolation(error: { code?: string; message?: string }): boolean {
  return error.code === '23505' || (error.message?.includes('duplicate key') ?? false);
}

export interface ExistingUserRow {
  id: string;
  role: string[] | null;
}

/** The users row of this login in this organization, if any. */
export async function findOrganizationUserRow(
  authUserId: string,
  organizationId: string,
): Promise<ExistingUserRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('users')
    .select('id, role')
    .eq('auth_user_id', authUserId)
    .eq('organization_id', organizationId)
    .maybeSingle();
  if (error) {
    throw new Error(`Failed to look up the users row: ${error.message}`);
  }
  return data as ExistingUserRow | null;
}

async function discardCreatedLogin(account: ProvisionedAccount): Promise<void> {
  if (!account.created) {
    return;
  }
  const { error } = await getSupabaseAdmin().auth.admin.deleteUser(account.authUserId);
  if (error) {
    console.error('[provisioned-login] could not remove the login created by this request');
  }
}

/**
 * Runs `work`; when it throws, removes the login only if this request created
 * it. `keepLogin` lets the caller veto the removal when another request stored
 * a row that now depends on the login (a lost race on the same address).
 */
export async function withLoginRollback<T>(
  account: ProvisionedAccount,
  work: () => Promise<T>,
  keepLogin: () => Promise<boolean> = async () => false,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(await keepLogin())) {
      await discardCreatedLogin(account);
    }
    throw error;
  }
}
