import 'server-only';

import {
  type HajjAnalyticsEventRow,
  insertHajjAnalyticsEvents,
} from '@/lib/repositories/hajj-analytics-events-repository';

import type { HajjAnalyticsBatch } from '@/lib/validations/hajj-analytics-event.schema';

// Card #687: turns a validated batch into rows. The organization and the season come from the
// season gate, never from the body.

interface SeasonScope {
  organizationId: string;
  seasonId: string;
}

export function toHajjAnalyticsRows(
  scope: SeasonScope,
  batch: HajjAnalyticsBatch,
): HajjAnalyticsEventRow[] {
  return batch.events.map((event) => ({
    organization_id: scope.organizationId,
    season_id: scope.seasonId,
    visitor_id: batch.visitorId,
    session_id: batch.sessionId,
    event_type: event.type,
    step_key: event.stepKey ?? null,
    target: event.target ?? null,
    device_type: batch.deviceType,
    source: batch.source,
  }));
}

export function recordHajjAnalyticsBatch(
  scope: SeasonScope,
  batch: HajjAnalyticsBatch,
): Promise<boolean> {
  return insertHajjAnalyticsEvents(toHajjAnalyticsRows(scope, batch));
}
