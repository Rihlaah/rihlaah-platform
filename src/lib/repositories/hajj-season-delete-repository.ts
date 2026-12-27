import 'server-only';

import { hajjDraftFolder } from '@/lib/services/hajj-registration/draft-paths';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import { HAJJ_DOCUMENTS_BUCKET } from './hajj-registration-repository';

// Card #764: deletes a season with everything in it (service role only). The caller proved with the
// organiser's own client that they may change the season.

const DELETE_SEASON_RPC = 'rpc_delete_hajj_season';

export type DeleteHajjSeasonResult =
  { ok: true; draftIds: string[] } | { ok: false; errorMessage: string };

export async function deleteHajjSeasonRows(target: {
  organizationId: string;
  seasonId: string;
}): Promise<DeleteHajjSeasonResult> {
  const { data, error } = await getSupabaseAdmin().rpc(DELETE_SEASON_RPC, {
    p_season_id: target.seasonId,
    p_organization_id: target.organizationId,
  });
  if (error) {
    return { ok: false, errorMessage: error.message };
  }
  return { ok: true, draftIds: (data as { draft_ids: string[] }).draft_ids };
}

type Bucket = ReturnType<ReturnType<typeof getSupabaseAdmin>['storage']['from']>;

async function filesIn(bucket: Bucket, folder: string): Promise<string[]> {
  const { data, error } = await bucket.list(folder);
  if (error) {
    throw error;
  }
  return data.map(({ name }) => `${folder}/${name}`);
}

/** The documents of one draft: drafts/hajj/<draft>/<traveller>/<file>. Throws when some may be left. */
export async function deleteHajjDraftDocuments(draftId: string): Promise<void> {
  const bucket = getSupabaseAdmin().storage.from(HAJJ_DOCUMENTS_BUCKET);
  const folders = await filesIn(bucket, hajjDraftFolder(draftId));
  const paths = (await Promise.all(folders.map((folder) => filesIn(bucket, folder)))).flat();
  if (!paths.length) {
    return;
  }
  const { error } = await bucket.remove(paths);
  if (error) {
    throw error;
  }
}
