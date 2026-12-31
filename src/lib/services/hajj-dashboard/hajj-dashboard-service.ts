import 'server-only';

import { markHajjRegistrationSeen } from '@/lib/repositories/hajj-dashboard-action-repository';
import {
  countHajjRegistrationViews,
  fetchHajjRegistrationRow,
  fetchHajjSeasonRows,
  fetchListedRegistration,
  fetchOrganizationHajjEnabled,
  fetchOrganizationHasHajjTrips,
  listHajjRegistrationRows,
} from '@/lib/repositories/hajj-dashboard-repository';
import { fetchRegistrationPotentialComments } from '@/lib/repositories/hajj-potential-repository';
import { toPotentialComment } from '@/lib/services/hajj-potentials/potential-mappers';
import { authenticateOrganizer } from '@/lib/services/organizer/organizer-auth';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';
import { createBearerUserClient } from '@/lib/supabase/bearer';

import { toDashboardSeason, toRegistrationListRow, toViewCounts } from './hajj-dashboard-mappers';
import { HAJJ_DASHBOARD_PAGE_SIZE } from './hajj-dashboard-types';
import { toRegistrationDetail } from './hajj-detail-mapper';
import { DEFAULT_LIST_VIEW } from './list-filters';

import type { HajjSeasonRow } from './hajj-dashboard-rows';
import type { HajjRegistrationDetail, HajjRegistrationListResult } from './hajj-dashboard-types';
import type { HajjListFilter } from './list-filters';
import type { HajjPotentialComment } from '@/lib/services/hajj-potentials/potential-types';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #683: the organiser's Hajj dashboard. Every read runs as the SIGNED-IN user (their bearer
// token), so RLS is the authorisation; an admin sees every organisation, hence every read names the
// organisation being shown. A caller who may not see something gets "not found", never a reason.

const BEARER_PREFIX = 'Bearer ';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NOT_FOUND_MESSAGE = 'Not found';

interface DashboardCaller {
  authHeader: string | null;
  organizationId?: string | null;
}

interface OpenedDashboard {
  client: SupabaseClient;
  organizationId: string;
  moduleEnabled: boolean;
}

async function openDashboard(caller: DashboardCaller): Promise<OpenedDashboard> {
  const { organizationId } = await authenticateOrganizer(caller.authHeader, caller.organizationId);
  const client = createBearerUserClient((caller.authHeader ?? '').slice(BEARER_PREFIX.length));
  const moduleEnabled = await fetchOrganizationHajjEnabled(client, organizationId);
  return { client, organizationId, moduleEnabled };
}

async function openEnabledDashboard(caller: DashboardCaller): Promise<OpenedDashboard> {
  const dashboard = await openDashboard(caller);
  if (!dashboard.moduleEnabled) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return dashboard;
}

export interface HajjModuleStatus {
  enabled: boolean;
  /** Card #766: only with the module off: whether Hajj trips are still there to read. */
  hasTrips?: boolean;
}

export async function getHajjModuleStatus(caller: DashboardCaller): Promise<HajjModuleStatus> {
  const { client, organizationId, moduleEnabled } = await openDashboard(caller);
  if (moduleEnabled) {
    return { enabled: true };
  }
  return { enabled: false, hasTrips: await fetchOrganizationHasHajjTrips(client, organizationId) };
}

function pickSeason(seasonRows: HajjSeasonRow[], seasonSlug: string | null | undefined) {
  if (!seasonSlug) {
    return seasonRows[0] ?? null;
  }
  const season = seasonRows.find((row) => row.slug === seasonSlug);
  if (!season) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return season;
}

function normalisePage(page: number): number {
  return Number.isInteger(page) && page >= 1 ? page : 1;
}

export interface HajjListRequest extends DashboardCaller, Partial<HajjListFilter> {
  seasonSlug?: string | null;
  search: string;
  page: number;
}

export async function listHajjDashboardRegistrations(
  request: HajjListRequest,
): Promise<HajjRegistrationListResult> {
  const { client, organizationId } = await openEnabledDashboard(request);
  const seasonRows = await fetchHajjSeasonRows(client, organizationId);
  const seasons = seasonRows.map(toDashboardSeason);
  const page = normalisePage(request.page);
  const chosen = pickSeason(seasonRows, request.seasonSlug);
  const empty = {
    seasons,
    season: null,
    rows: [],
    total: 0,
    counts: {},
    page,
    pageSize: HAJJ_DASHBOARD_PAGE_SIZE,
  };
  if (!chosen) {
    return empty;
  }
  const scope = { seasonId: chosen.id, search: request.search.trim() };
  const [rows, counts] = await Promise.all([
    listHajjRegistrationRows(client, {
      ...scope,
      limit: HAJJ_DASHBOARD_PAGE_SIZE,
      offset: (page - 1) * HAJJ_DASHBOARD_PAGE_SIZE,
      view: request.view ?? DEFAULT_LIST_VIEW,
    }),
    countHajjRegistrationViews(client, scope),
  ]);
  return {
    ...empty,
    season: toDashboardSeason(chosen),
    rows: rows.map(toRegistrationListRow),
    total: Number(rows[0]?.total_count ?? 0),
    counts: toViewCounts(counts),
  };
}

export interface HajjSeasonReaderRequest extends DashboardCaller {
  seasonSlug?: string | null;
}

export interface HajjSeasonsReader {
  client: SupabaseClient;
  organizationId: string;
  /** Every season of the organisation, newest first. */
  seasonRows: HajjSeasonRow[];
  /** The requested season (or the newest); null when the organisation has no season yet. */
  season: HajjSeasonRow | null;
}

/** Sign-in, module on, the organisation's seasons; a slug that is not one of them is "not found". */
export async function openHajjSeasonsReader(
  request: HajjSeasonReaderRequest,
): Promise<HajjSeasonsReader> {
  const { client, organizationId } = await openEnabledDashboard(request);
  const seasonRows = await fetchHajjSeasonRows(client, organizationId);
  return { client, organizationId, seasonRows, season: pickSeason(seasonRows, request.seasonSlug) };
}

/** The checks every season read shares: sign-in, module on, the season is the organisation's. */
export async function openHajjSeasonReader(
  request: HajjSeasonReaderRequest,
): Promise<{ client: SupabaseClient; season: HajjSeasonRow }> {
  const { client, season } = await openHajjSeasonsReader(request);
  if (!season) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  return { client, season };
}

export interface HajjDetailRequest extends DashboardCaller {
  registrationId: string;
}

// Only clears the "changed by the customer" mark in the list, so a failure never blocks the page.
async function markSeen(registrationId: string, organizationId: string): Promise<void> {
  try {
    await markHajjRegistrationSeen({ registrationId, organizationId });
  } catch (error: unknown) {
    console.error('[hajj-dashboard] marking a registration as seen failed', error);
  }
}

/** Card #860: what was noted while it was still a potential; a failure never blocks the page. */
async function earlierComments(
  client: SupabaseClient,
  organizationId: string,
  registrationId: string,
): Promise<HajjPotentialComment[]> {
  try {
    const rows = await fetchRegistrationPotentialComments(client, organizationId, registrationId);
    return rows.map(toPotentialComment);
  } catch (error: unknown) {
    console.error('[hajj-dashboard] reading the comments of the potential failed', error);
    return [];
  }
}

export async function getHajjRegistrationDetail(
  request: HajjDetailRequest,
): Promise<HajjRegistrationDetail> {
  if (!UUID_PATTERN.test(request.registrationId)) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const { client, organizationId } = await openEnabledDashboard(request);
  const [row, seasonRows] = await Promise.all([
    fetchHajjRegistrationRow(client, request.registrationId),
    fetchHajjSeasonRows(client, organizationId),
  ]);
  const season = seasonRows.find((candidate) => candidate.id === row?.season?.id);
  if (!row || !season) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const [listed, potentialComments] = await Promise.all([
    fetchListedRegistration(client, season.id, row.id),
    earlierComments(client, organizationId, row.id),
  ]);
  await markSeen(row.id, organizationId);
  return {
    ...toRegistrationDetail(row, { seasonName: toDashboardSeason(season).name, listed }),
    potentialComments,
  };
}
