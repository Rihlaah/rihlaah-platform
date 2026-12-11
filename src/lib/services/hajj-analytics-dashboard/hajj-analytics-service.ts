import 'server-only';

import {
  fetchHajjAnalyticsSeasonSource,
  fetchHajjAnalyticsSummary,
} from '@/lib/repositories/hajj-analytics-repository';
import { buildPublicHajjSeasonView } from '@/lib/services/hajj/build-public-season-view';
import { toDashboardSeason } from '@/lib/services/hajj-dashboard/hajj-dashboard-mappers';
import { openHajjSeasonsReader } from '@/lib/services/hajj-dashboard/hajj-dashboard-service';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

import { resolveAnalyticsRange } from './analytics-range';
import { buildAnalyticsView, buildEmptyAnalyticsView } from './build-analytics-view';
import { toAnalyticsSeasonContent } from './season-content-mapper';

import type { HajjAnalyticsView } from './analytics-types';

// Card #687: the organiser's Hajj analytics. Every read runs as the SIGNED-IN user, so RLS decides
// what they see; a caller who may not see the season gets "not found", never a reason.

const NOT_FOUND_MESSAGE = 'Not found';

export interface HajjAnalyticsRequest {
  authHeader: string | null;
  organizationId?: string | null;
  seasonSlug: string | null;
  /** Null: from the season's creation. */
  from: Date | null;
  /** Null: now. */
  to: Date | null;
  /** Injected so the default range is testable. */
  now?: Date;
}

export async function getHajjAnalytics(request: HajjAnalyticsRequest): Promise<HajjAnalyticsView> {
  const { client, organizationId, seasonRows, season } = await openHajjSeasonsReader(request);
  const seasons = seasonRows.map(toDashboardSeason);
  if (!season) {
    return buildEmptyAnalyticsView(seasons);
  }
  const source = await fetchHajjAnalyticsSeasonSource(client, organizationId, season.id);
  if (!source) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const range = resolveAnalyticsRange(
    request,
    new Date(source.seasonCreatedAt),
    request.now ?? new Date(),
  );
  const summary = await fetchHajjAnalyticsSummary(client, { seasonId: season.id, ...range });
  if (!summary) {
    throw new OrganizerNotFoundError(NOT_FOUND_MESSAGE);
  }
  const content = toAnalyticsSeasonContent(
    buildPublicHajjSeasonView({ ...source, basePath: '', isPreview: false }),
  );
  return buildAnalyticsView({
    summary,
    season: content,
    seasons,
    selected: toDashboardSeason(season),
  });
}
