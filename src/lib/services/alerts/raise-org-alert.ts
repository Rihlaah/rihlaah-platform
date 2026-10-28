import type { SupabaseClient } from '@supabase/supabase-js';

// Card #297 (PLAT-225): org alerts are raised through rpc_raise_org_alert,
// which inserts with ON CONFLICT DO NOTHING against the partial unique index on
// OPEN booking alerts (booking_id, category, title, pilgrim_id). A plain insert
// of an open duplicate fails with 23505 (and a batched insert fails entirely),
// so the platform never inserts into org_alerts directly. A NULL return means
// an identical alert is already open, which is not an error.

const RAISE_ORG_ALERT_RPC = 'rpc_raise_org_alert';

export type OrgAlertCategory =
  'financial' | 'operational' | 'documentation' | 'system' | 'payment_failed';
export type OrgAlertUrgency = 'high' | 'medium' | 'info';

export interface OrgAlertInput {
  organizationId: string;
  category: OrgAlertCategory;
  urgency: OrgAlertUrgency;
  title: string;
  message: string;
  tripId?: string | null;
  bookingId?: string | null;
  pilgrimId?: string | null;
  actionLink?: string | null;
}

/** created = new row; skipped = an identical alert is already open; error = the RPC failed. */
export type RaiseOrgAlertOutcome = 'created' | 'skipped' | 'error';

export interface RaiseOrgAlertsSummary {
  created: number;
  skipped: number;
  failed: number;
}

function toRpcArguments(alert: OrgAlertInput): Record<string, unknown> {
  return {
    p_organization_id: alert.organizationId,
    p_category: alert.category,
    p_urgency: alert.urgency,
    p_title: alert.title,
    p_message: alert.message,
    p_trip_id: alert.tripId ?? null,
    p_booking_id: alert.bookingId ?? null,
    p_pilgrim_id: alert.pilgrimId ?? null,
    p_action_link: alert.actionLink ?? null,
  };
}

export async function raiseOrgAlert(
  client: Pick<SupabaseClient, 'rpc'>,
  alert: OrgAlertInput,
): Promise<RaiseOrgAlertOutcome> {
  const { data, error } = await client.rpc(RAISE_ORG_ALERT_RPC, toRpcArguments(alert));
  if (error) {
    console.error('raiseOrgAlert: rpc_raise_org_alert failed', error);
    return 'error';
  }
  return data ? 'created' : 'skipped';
}

/** Cron checkers count 'created' and 'skipped'; an RPC failure is 'ignored'. */
export function checkerOutcomeFor(
  outcome: RaiseOrgAlertOutcome,
): 'created' | 'skipped' | 'ignored' {
  return outcome === 'error' ? 'ignored' : outcome;
}

function countOutcome(summary: RaiseOrgAlertsSummary, outcome: RaiseOrgAlertOutcome): void {
  if (outcome === 'created') {
    summary.created += 1;
  } else if (outcome === 'skipped') {
    summary.skipped += 1;
  } else {
    summary.failed += 1;
  }
}

/** Raises the alerts one by one so one open duplicate never blocks the others. */
export async function raiseOrgAlerts(
  client: Pick<SupabaseClient, 'rpc'>,
  alerts: readonly OrgAlertInput[],
): Promise<RaiseOrgAlertsSummary> {
  const summary: RaiseOrgAlertsSummary = { created: 0, skipped: 0, failed: 0 };
  for (const alert of alerts) {
    countOutcome(summary, await raiseOrgAlert(client, alert));
  }
  return summary;
}
