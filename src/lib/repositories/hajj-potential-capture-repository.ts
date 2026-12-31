import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Card #860: writes of the public Hajj form before it is sent (`hajj_potentials`). Service-role
// client; the table takes no insert from anon or authenticated. A database error can quote what
// the visitor typed, so only its code goes into the thrown error (and so into logs and Sentry).

const SAVE_RPC = 'rpc_save_hajj_potential';
const ERASE_RPC = 'rpc_erase_hajj_potential';
const LINK_RPC = 'rpc_link_hajj_potential';

/** One entry: the season and the SHA-256 of the visitor's token. */
export interface HajjPotentialKey {
  seasonId: string;
  tokenHash: string;
}

export interface HajjPotentialDocuments {
  draft_id: string;
  photo_path: string | null;
  passport_path: string | null;
}

export interface SaveHajjPotentialInput extends HajjPotentialKey {
  revision: number;
  typed: Record<string, unknown>;
  /** Replaces the stored photos; null leaves them. */
  documents: HajjPotentialDocuments | null;
}

export type SaveHajjPotentialResult = 'saved' | 'season_not_found' | 'invalid_documents';

interface DatabaseError {
  code?: string;
  message?: string;
}

function failureOf(action: string, { code }: DatabaseError): Error {
  return new Error(`${action} failed (${code || 'no code'})`);
}

const keyParams = ({ seasonId, tokenHash }: HajjPotentialKey) => ({
  p_season_id: seasonId,
  p_token_hash: tokenHash,
});

export async function hajjPotentialExists(key: HajjPotentialKey): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_potentials')
    .select('id')
    .eq('season_id', key.seasonId)
    .eq('token_hash', key.tokenHash)
    .maybeSingle<{ id: string }>();
  if (error) {
    throw failureOf('hajj_potentials read', error);
  }
  return !!data;
}

export async function saveHajjPotential(
  input: SaveHajjPotentialInput,
): Promise<SaveHajjPotentialResult> {
  const { error } = await getSupabaseAdmin().rpc(SAVE_RPC, {
    ...keyParams(input),
    p_revision: input.revision,
    p_typed: input.typed,
    p_documents: input.documents,
  });
  if (!error) {
    return 'saved';
  }
  switch (error.message?.trim()) {
    case 'SEASON_NOT_FOUND':
      return 'season_not_found';
    case 'INVALID_DOCUMENT_PATH':
      return 'invalid_documents';
    default:
      throw failureOf(SAVE_RPC, error);
  }
}

export async function eraseHajjPotential(key: HajjPotentialKey): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc(ERASE_RPC, keyParams(key));
  if (error) {
    throw failureOf(ERASE_RPC, error);
  }
}

export async function linkHajjPotential(
  key: HajjPotentialKey,
  registrationId: string,
): Promise<void> {
  const { error } = await getSupabaseAdmin().rpc(LINK_RPC, {
    ...keyParams(key),
    p_registration_id: registrationId,
  });
  if (error) {
    throw failureOf(LINK_RPC, error);
  }
}
