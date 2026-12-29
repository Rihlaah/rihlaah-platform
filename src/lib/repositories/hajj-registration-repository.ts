import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

// Public Hajj registration writes (card #683). Service-role client, explicit columns. The
// registration itself is written atomically by rpc_create_hajj_registration (rihlaah-backend).

export const HAJJ_DOCUMENTS_BUCKET = 'pilgrim-documents';
const CREATE_REGISTRATION_RPC = 'rpc_create_hajj_registration';
const DRAFT_COLUMNS = 'id, season_id, token_hash, expires_at';

export interface HajjDraftRow {
  id: string;
  season_id: string;
  token_hash: string;
  expires_at: string;
}

export interface CreatedHajjRegistration {
  registration_id: string;
  registration_number: string;
}

export type CreateHajjRegistrationResult =
  | { ok: true; registration: CreatedHajjRegistration }
  | { ok: false; errorMessage: string; details: string | null };

export async function insertHajjDraft(input: {
  seasonId: string;
  tokenHash: string;
  expiresAt: string;
}): Promise<string | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registration_drafts')
    .insert({ season_id: input.seasonId, token_hash: input.tokenHash, expires_at: input.expiresAt })
    .select('id')
    .single<{ id: string }>();
  if (error) {
    console.error('[hajj-registration-repository] draft insert failed', error);
    return null;
  }
  return data.id;
}

export async function findHajjDraft(draftId: string): Promise<HajjDraftRow | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registration_drafts')
    .select(DRAFT_COLUMNS)
    .eq('id', draftId)
    .maybeSingle<HajjDraftRow>();
  return error ? null : data;
}

/** True when a registration already holds this draft (or the check itself failed). */
export async function isHajjDraftUsed(draftId: string): Promise<boolean> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .select('id')
    .eq('draft_id', draftId)
    .limit(1);
  return !!error || (data?.length ?? 0) > 0;
}

export async function createHajjRegistration(input: {
  seasonId: string;
  draftId: string | null;
  payload: Record<string, unknown>;
}): Promise<CreateHajjRegistrationResult> {
  const { data, error } = await getSupabaseAdmin().rpc(CREATE_REGISTRATION_RPC, {
    p_season_id: input.seasonId,
    p_draft_id: input.draftId,
    p_payload: input.payload,
  });
  if (error) {
    return { ok: false, errorMessage: error.message ?? '', details: error.details ?? null };
  }
  return { ok: true, registration: data as CreatedHajjRegistration };
}

/** Every object path under a folder, one level of sub-folders deep (drafts/hajj/<draft>/<person>/…). */
export async function listHajjDraftFiles(draftFolder: string): Promise<string[]> {
  const storage = getSupabaseAdmin().storage.from(HAJJ_DOCUMENTS_BUCKET);
  const { data: folders } = await storage.list(draftFolder);
  const paths: string[] = [];
  for (const folder of folders ?? []) {
    const { data: files } = await storage.list(`${draftFolder}/${folder.name}`);
    paths.push(...(files ?? []).map((file) => `${draftFolder}/${folder.name}/${file.name}`));
  }
  return paths;
}

export async function removeHajjDraftFiles(paths: string[]): Promise<void> {
  if (!paths.length) {
    return;
  }
  const { error } = await getSupabaseAdmin().storage.from(HAJJ_DOCUMENTS_BUCKET).remove(paths);
  if (error) {
    console.error('[hajj-registration-repository] draft file cleanup failed', error);
  }
}
