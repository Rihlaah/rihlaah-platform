import 'server-only';

import {
  type HajjRefusalCode,
  isHajjRefusalCode,
} from '@/lib/services/hajj-registration-actions/refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HajjRequestStep } from '@/lib/services/hajj-dashboard/registration-status';
import type { SupabaseClient } from '@supabase/supabase-js';

// Cards #769 and #830: asking for the package (step 1) and for the details (step 2). The reads take the SIGNED-IN user's client, so RLS
// proves access; the token and the stamp are written with the service role.

const RECIPIENT_COLUMNS = `id, status, registration_number,
  contact_first_name, contact_last_name, contact_email, package_check_requested_at,
  package_reminder_count, details_requested_at, details_reminder_count,
  season:hajj_seasons(slug, label, expected_start_date)`;

export interface HajjPackageRecipient {
  id: string;
  status: string;
  registration_number: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string | null;
  package_check_requested_at: string | null;
  package_reminder_count: number;
  details_requested_at: string | null;
  details_reminder_count: number;
  season: { slug: string; label: string; expected_start_date: string | null } | null;
}

export interface HajjSeasonKey {
  organizationId: string;
  seasonId: string;
  step: HajjRequestStep;
}

export interface HajjRecipientPage extends HajjSeasonKey {
  /** The last registration of the previous batch. */
  after: string | null;
  limit: number;
}

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj package request: ${action} failed: ${error.message}`);
}

/** The registrations a bulk request of a step goes to. */
const RECIPIENT_STATUS: Record<HajjRequestStep, string> = {
  package_check: 'new',
  details: 'package_bought',
};

/** The column a request of a step is stamped in, and the reminders that start again with it. */
const REQUEST_STAMP = {
  package_check: { requestedAt: 'package_check_requested_at', reminders: 'package_reminder_count' },
  details: { requestedAt: 'details_requested_at', reminders: 'details_reminder_count' },
} as const;

export async function countHajjRequestRecipients(
  client: SupabaseClient,
  key: HajjSeasonKey,
): Promise<number> {
  const query = client
    .from('hajj_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', key.organizationId)
    .eq('season_id', key.seasonId)
    .eq('status', RECIPIENT_STATUS[key.step]);
  const { count, error } = await (key.step === 'details'
    ? query.is('details_submitted_at', null)
    : query);
  if (error) {
    throw failed('counting the recipients', error);
  }
  return count ?? 0;
}

/** The recipients of a season in a fixed order, so batches neither overlap nor repeat. */
export async function listHajjRequestRecipients(
  client: SupabaseClient,
  page: HajjRecipientPage,
): Promise<HajjPackageRecipient[]> {
  const inSeason = client
    .from('hajj_registrations')
    .select(RECIPIENT_COLUMNS)
    .eq('organization_id', page.organizationId)
    .eq('season_id', page.seasonId)
    .eq('status', RECIPIENT_STATUS[page.step]);
  const asked = page.step === 'details' ? inSeason.is('details_submitted_at', null) : inSeason;
  const query = asked.order('id').limit(page.limit);
  const { data, error } = await (page.after ? query.gt('id', page.after) : query);
  if (error) {
    throw failed('reading the recipients', error);
  }
  return (data ?? []) as unknown as HajjPackageRecipient[];
}

/** A fresh personal token; older links stop working. The token is never logged or stored here. */
export async function issueHajjAccessToken(
  registrationId: string,
): Promise<{ ok: true; data: string } | { ok: false; code: HajjRefusalCode }> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_issue_hajj_access_token', {
    p_registration_id: registrationId,
  });
  if (!error) {
    return { ok: true, data: data as string };
  }
  if (isHajjRefusalCode(error.message)) {
    return { ok: false, code: error.message };
  }
  throw failed('issuing the link', error);
}

/** The request went out: the reminders count from now. */
export async function stampHajjRequest(key: {
  registrationId: string;
  organizationId: string;
  step: HajjRequestStep;
}): Promise<void> {
  const { requestedAt, reminders } = REQUEST_STAMP[key.step];
  const { error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .update({ [requestedAt]: new Date().toISOString(), [reminders]: 0 })
    .eq('id', key.registrationId)
    .eq('organization_id', key.organizationId);
  if (error) {
    throw failed('stamping the request', error);
  }
}

export interface HajjDueReminder {
  registration_id: string;
  organization_id: string;
  season_id: string;
  reminder_number: number;
  step: HajjRequestStep;
}

/**
 * The reminders that are due, counted as sent in the same statement: each one is handed out once.
 * Call it once per run.
 */
export async function claimHajjPackageReminders(): Promise<HajjDueReminder[]> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_claim_hajj_package_reminders');
  if (error) {
    throw failed('claiming the reminders', error);
  }
  return (data ?? []) as HajjDueReminder[];
}

export type HajjReminderRecipient = HajjPackageRecipient & {
  package_reported_at: string | null;
  details_submitted_at: string | null;
};

/** Service role: the cron has no signed-in user. */
export async function fetchHajjReminderRecipient(key: {
  registrationId: string;
  organizationId: string;
}): Promise<HajjReminderRecipient | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .select(`${RECIPIENT_COLUMNS}, package_reported_at, details_submitted_at`)
    .eq('id', key.registrationId)
    .eq('organization_id', key.organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the registration', error);
  }
  return (data as unknown as HajjReminderRecipient | null) ?? null;
}
