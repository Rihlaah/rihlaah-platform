import 'server-only';

import {
  countPotentials,
  fetchPotentialComments,
  fetchPotentialRow,
  fetchPotentialSeason,
  listPotentialRows,
} from '@/lib/repositories/hajj-potential-repository';
import { toDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-mappers';
import { openHajjSeasonsReader } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import {
  toPotentialComment,
  toPotentialCounts,
  toPotentialListRow,
  toPotentialSeason,
} from './potential-mappers';
import {
  HAJJ_POTENTIALS_PAGE_SIZE,
  type HajjPotentialDetail,
  type HajjPotentialListResult,
  parsePotentialStatus,
} from './potential-types';

import type { HajjSeasonsReader } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';

// Card #860: the organiser's reads of the potentials. They run as the signed-in user and name the
// organisation; "not found" never says why.

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

interface PotentialCaller {
  authHeader: string | null;
  organizationId?: string | null;
}

export interface PotentialListRequest extends PotentialCaller {
  seasonSlug?: string | null;
  search: string;
  status: string | null;
  page: number;
}

async function seasonOf(reader: HajjSeasonsReader, seasonId: string) {
  const row = await fetchPotentialSeason(reader.client, reader.organizationId, seasonId);
  if (!row) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return toPotentialSeason(row);
}

export async function listHajjPotentials(
  request: PotentialListRequest,
): Promise<HajjPotentialListResult> {
  const reader = await openHajjSeasonsReader(request);
  const seasons = reader.seasonRows.map(toDashboardSeason);
  const page = Number.isInteger(request.page) && request.page >= 1 ? request.page : 1;
  const base = { seasons, page, pageSize: HAJJ_POTENTIALS_PAGE_SIZE };
  if (!reader.season) {
    return { ...base, season: null, rows: [], total: 0, counts: toPotentialCounts([]) };
  }
  const scope = { seasonId: reader.season.id, search: request.search.trim() };
  const [season, rows, counts] = await Promise.all([
    seasonOf(reader, reader.season.id),
    listPotentialRows(reader.client, {
      ...scope,
      status: parsePotentialStatus(request.status),
      limit: HAJJ_POTENTIALS_PAGE_SIZE,
      offset: (page - 1) * HAJJ_POTENTIALS_PAGE_SIZE,
    }),
    countPotentials(reader.client, scope),
  ]);
  return {
    ...base,
    season: toDashboardSeason(reader.season),
    rows: rows.map((row) => toPotentialListRow(row, season)),
    total: Number(rows[0]?.total_count ?? 0),
    counts: toPotentialCounts(counts),
  };
}

export async function getHajjPotential(
  request: PotentialCaller & { potentialId: string },
): Promise<HajjPotentialDetail> {
  if (!UUID_PATTERN.test(request.potentialId)) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const reader = await openHajjSeasonsReader({ ...request, seasonSlug: null });
  const key = { potentialId: request.potentialId, organizationId: reader.organizationId };
  const row = await fetchPotentialRow(reader.client, key);
  if (!row) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const [season, comments] = await Promise.all([
    seasonOf(reader, row.season_id),
    fetchPotentialComments(reader.client, key.organizationId, [row.id]),
  ]);
  return {
    id: row.id,
    status: parsePotentialStatus(row.status) ?? 'new',
    season,
    typed: row.typed ?? {},
    corrections: row.corrections ?? {},
    // A path whose draft was purged names no file any more, as in the list.
    hasPhoto: !!(row.draft_id && row.photo_path),
    hasPassportCopy: !!(row.draft_id && row.passport_path),
    createdAt: row.created_at,
    lastActivityAt: row.last_activity_at,
    customerUpdatedAt: row.customer_updated_at,
    comments: comments.map(toPotentialComment),
  };
}
