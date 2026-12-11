import 'server-only';

import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  HajjDeviceType,
  HajjEventType,
  HajjVisitorSource,
} from '@/lib/services/hajj-analytics/hajj-event-types';

// Card #687: anonymous events of the public Hajj page. Service-role client; the table has no
// insert policy for anon or authenticated (rihlaah-backend, hajj_analytics_events).

export interface HajjAnalyticsEventRow {
  organization_id: string;
  season_id: string;
  visitor_id: string;
  session_id: string;
  event_type: HajjEventType;
  step_key: string | null;
  target: string | null;
  device_type: HajjDeviceType;
  source: HajjVisitorSource;
}

/** Inserts the rows in one statement; returns false when the insert failed (logged here). */
export async function insertHajjAnalyticsEvents(rows: HajjAnalyticsEventRow[]): Promise<boolean> {
  const { error } = await getSupabaseAdmin().from('hajj_analytics_events').insert(rows);
  if (error) {
    console.error('[hajj-analytics-events-repository] insert failed', error);
    return false;
  }
  return true;
}
