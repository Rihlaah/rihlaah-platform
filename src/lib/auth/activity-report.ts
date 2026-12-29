import type { SupabaseClient } from '@supabase/supabase-js';

/** How often an active tab tells the backend about it, at most. */
export const ACTIVITY_REPORT_INTERVAL_MS = 300_000;

/**
 * Reports the signed-in user's activity to the backend (`users.last_activity`,
 * shown as "Laatste activiteit" in the admin panel). Call it on every activity
 * event: it reports at most once per interval. A failed report never reaches
 * the user; the next interval tries again.
 */
export function createActivityReporter(supabase: Pick<SupabaseClient, 'rpc'>) {
  let lastReportAt: number | null = null;

  return async function reportActivity(now: number): Promise<void> {
    if (lastReportAt !== null && now - lastReportAt < ACTIVITY_REPORT_INTERVAL_MS) {
      return;
    }
    lastReportAt = now;
    try {
      await supabase.rpc('record_user_activity');
    } catch {
      // Telemetry only: being offline must not disturb the page.
    }
  };
}
