import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HajjPotentialFields } from '@/lib/services/hajj-potentials/potential-types';
import type { StoredHajjDocumentRequirement } from '@/lib/types/hajj';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #860: potentials of the Hajj dashboard. Every read and write takes the SIGNED-IN user's
// client, so RLS and the column grants are the authorisation; only the conversion uses the service
// role, after the caller read the potential. `token_hash` is not granted, so no `select *`.

// Not `token_hash`.
const POTENTIAL_COLUMNS = `id, season_id, status, typed, corrections, draft_id, photo_path,
  passport_path, created_at, customer_updated_at, last_activity_at`;
const SEASON_RULE_COLUMNS = `id, slug, label, expected_start_date, max_persons,
  passport_copy_requirement, photo_requirement, features, content`;
const COMMENT_COLUMNS = 'id, author_name, body, created_at';

export interface HajjPotentialRow {
  id: string;
  season_id: string;
  status: string;
  typed: HajjPotentialFields | null;
  corrections: HajjPotentialFields | null;
  draft_id: string | null;
  photo_path: string | null;
  passport_path: string | null;
  created_at: string;
  customer_updated_at: string | null;
  last_activity_at: string;
}

export interface HajjPotentialListRpcRow {
  potential_id: string;
  status: string;
  fields: HajjPotentialFields | null;
  has_photo: boolean;
  has_passport_copy: boolean;
  comment_count: number | string;
  created_at: string;
  last_activity_at: string;
  total_count: number | string;
}

export interface HajjPotentialSeasonRow {
  id: string;
  slug: string;
  label: string;
  expected_start_date: string;
  max_persons: number;
  passport_copy_requirement: StoredHajjDocumentRequirement;
  photo_requirement: StoredHajjDocumentRequirement;
  features: unknown;
  content: unknown;
}

export interface HajjPotentialCommentRow {
  id: string;
  author_name: string | null;
  body: string;
  created_at: string;
}

export interface HajjPotentialKey {
  potentialId: string;
  organizationId: string;
}

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj potentials: ${action} failed: ${error.message}`);
}

export async function fetchPotentialSeason(
  client: SupabaseClient,
  organizationId: string,
  seasonId: string,
): Promise<HajjPotentialSeasonRow | null> {
  const { data, error } = await client
    .from('hajj_seasons')
    .select(SEASON_RULE_COLUMNS)
    .eq('organization_id', organizationId)
    .eq('id', seasonId)
    .maybeSingle();
  if (error) {
    throw failed('reading the season', error);
  }
  return (data as unknown as HajjPotentialSeasonRow | null) ?? null;
}

export interface HajjPotentialListParams {
  seasonId: string;
  search: string;
  status: string | null;
  limit: number;
  offset: number;
}

export async function listPotentialRows(
  client: SupabaseClient,
  params: HajjPotentialListParams,
): Promise<HajjPotentialListRpcRow[]> {
  const { data, error } = await client.rpc('rpc_list_hajj_potentials', {
    p_season_id: params.seasonId,
    p_search: params.search || null,
    p_status: params.status,
    p_limit: params.limit,
    p_offset: params.offset,
  });
  if (error) {
    throw failed('listing', error);
  }
  return (data ?? []) as HajjPotentialListRpcRow[];
}

export async function countPotentials(
  client: SupabaseClient,
  { seasonId, search }: { seasonId: string; search: string },
): Promise<{ status: string; total: number | string }[]> {
  const { data, error } = await client.rpc('rpc_count_hajj_potentials', {
    p_season_id: seasonId,
    p_search: search || null,
  });
  if (error) {
    throw failed('counting', error);
  }
  return (data ?? []) as { status: string; total: number | string }[];
}

/** An open potential (not yet a registration) of the organisation. */
export async function fetchPotentialRow(
  client: SupabaseClient,
  key: HajjPotentialKey,
): Promise<HajjPotentialRow | null> {
  const { data, error } = await client
    .from('hajj_potentials')
    .select(POTENTIAL_COLUMNS)
    .eq('id', key.potentialId)
    .eq('organization_id', key.organizationId)
    .is('registration_id', null)
    .maybeSingle();
  if (error) {
    throw failed('reading', error);
  }
  return (data as unknown as HajjPotentialRow | null) ?? null;
}

/** False when no open potential of the organisation was touched. */
export async function updatePotentialRow(
  client: SupabaseClient,
  key: HajjPotentialKey,
  patch: { status?: string; corrections?: HajjPotentialFields },
): Promise<boolean> {
  const { data, error } = await client
    .from('hajj_potentials')
    .update(patch)
    .eq('id', key.potentialId)
    .eq('organization_id', key.organizationId)
    .is('registration_id', null)
    .select('id');
  if (error) {
    throw failed('saving', error);
  }
  return (data ?? []).length > 0;
}

export async function deletePotentialRow(
  client: SupabaseClient,
  key: HajjPotentialKey,
): Promise<boolean> {
  const { data, error } = await client
    .from('hajj_potentials')
    .delete()
    .eq('id', key.potentialId)
    .eq('organization_id', key.organizationId)
    .is('registration_id', null)
    .select('id');
  if (error) {
    throw failed('deleting', error);
  }
  return (data ?? []).length > 0;
}

export async function fetchPotentialComments(
  client: SupabaseClient,
  organizationId: string,
  potentialIds: string[],
): Promise<HajjPotentialCommentRow[]> {
  const { data, error } = await client
    .from('hajj_potential_comments')
    .select(COMMENT_COLUMNS)
    .in('potential_id', potentialIds)
    .eq('organization_id', organizationId)
    .order('created_at', { ascending: true });
  if (error) {
    throw failed('reading the comments', error);
  }
  return (data ?? []) as HajjPotentialCommentRow[];
}

/** The comments of the potential a registration came from. */
export async function fetchRegistrationPotentialComments(
  client: SupabaseClient,
  organizationId: string,
  registrationId: string,
): Promise<HajjPotentialCommentRow[]> {
  const { data, error } = await client
    .from('hajj_potentials')
    .select('id')
    .eq('registration_id', registrationId)
    .eq('organization_id', organizationId);
  if (error) {
    throw failed('looking up the potential of a registration', error);
  }
  const ids = (data ?? []).map((row) => row.id as string);
  return ids.length ? fetchPotentialComments(client, organizationId, ids) : [];
}

/** The author is set by the database (`author_user_id` defaults to the signed-in user). */
export async function insertPotentialComment(
  client: SupabaseClient,
  comment: HajjPotentialKey & { authorName: string; body: string },
): Promise<HajjPotentialCommentRow> {
  const { data, error } = await client
    .from('hajj_potential_comments')
    .insert({
      potential_id: comment.potentialId,
      organization_id: comment.organizationId,
      author_name: comment.authorName,
      body: comment.body,
    })
    .select(COMMENT_COLUMNS)
    .single();
  if (error) {
    throw failed('adding a comment', error);
  }
  return data as HajjPotentialCommentRow;
}

export async function deletePotentialComment(
  client: SupabaseClient,
  key: HajjPotentialKey & { commentId: string },
): Promise<boolean> {
  const { data, error } = await client
    .from('hajj_potential_comments')
    .delete()
    .eq('id', key.commentId)
    .eq('potential_id', key.potentialId)
    .eq('organization_id', key.organizationId)
    .select('id');
  if (error) {
    throw failed('deleting a comment', error);
  }
  return (data ?? []).length > 0;
}

export async function fetchCommentAuthorName(
  client: SupabaseClient,
  authUserId: string,
): Promise<string> {
  const { data, error } = await client
    .from('users')
    .select('first_name, last_name')
    .eq('auth_user_id', authUserId)
    .limit(1);
  if (error) {
    throw failed('reading the author name', error);
  }
  const row = data?.[0];
  return [row?.first_name, row?.last_name].filter(Boolean).join(' ');
}

export type ConvertPotentialResult =
  | { ok: true; registration: { registration_id: string; registration_number: string } }
  | { ok: false; errorMessage: string; details: string | null };

export async function convertPotentialRow(
  input: HajjPotentialKey & { payload: Record<string, unknown> },
): Promise<ConvertPotentialResult> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_convert_hajj_potential', {
    p_potential_id: input.potentialId,
    p_organization_id: input.organizationId,
    p_payload: input.payload,
  });
  if (error) {
    return { ok: false, errorMessage: error.message ?? '', details: error.details ?? null };
  }
  return {
    ok: true,
    registration: data as { registration_id: string; registration_number: string },
  };
}
