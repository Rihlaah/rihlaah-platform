import 'server-only';

import {
  type HajjRefusalCode,
  isHajjRefusalCode,
} from '@/lib/services/hajj-registration-actions/refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { SupabaseClient } from '@supabase/supabase-js';

// Card #769: asking for the package details. The reads take the SIGNED-IN user's client, so RLS
// proves access; the token and the stamp are written with the service role.

const RECIPIENT_COLUMNS = `id, status, registration_number,
  contact_first_name, contact_last_name, contact_email, package_request_sent_at, reminder_count,
  season:hajj_seasons(slug, label, expected_start_date)`;

export interface HajjPackageRecipient {
  id: string;
  status: string;
  registration_number: string;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string | null;
  package_request_sent_at: string | null;
  reminder_count: number;
  season: { slug: string; label: string; expected_start_date: string | null } | null;
}

export interface HajjSeasonKey {
  organizationId: string;
  seasonId: string;
}

export interface HajjRecipientPage extends HajjSeasonKey {
  /** The last registration of the previous batch. */
  after: string | null;
  limit: number;
}

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj package request: ${action} failed: ${error.message}`);
}

export async function countNewHajjRegistrations(
  client: SupabaseClient,
  key: HajjSeasonKey,
): Promise<number> {
  const { count, error } = await client
    .from('hajj_registrations')
    .select('id', { count: 'exact', head: true })
    .eq('organization_id', key.organizationId)
    .eq('season_id', key.seasonId)
    .eq('status', 'new');
  if (error) {
    throw failed('counting the new registrations', error);
  }
  return count ?? 0;
}

/** The new registrations of a season in a fixed order, so batches neither overlap nor repeat. */
export async function listNewHajjRegistrations(
  client: SupabaseClient,
  page: HajjRecipientPage,
): Promise<HajjPackageRecipient[]> {
  const query = client
    .from('hajj_registrations')
    .select(RECIPIENT_COLUMNS)
    .eq('organization_id', page.organizationId)
    .eq('season_id', page.seasonId)
    .eq('status', 'new')
    .order('id')
    .limit(page.limit);
  const { data, error } = await (page.after ? query.gt('id', page.after) : query);
  if (error) {
    throw failed('reading the new registrations', error);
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
export async function stampHajjPackageRequest(key: {
  registrationId: string;
  organizationId: string;
}): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .update({ package_request_sent_at: new Date().toISOString(), reminder_count: 0 })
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

export type HajjReminderRecipient = HajjPackageRecipient & { submitted_at: string | null };

/** Service role: the cron has no signed-in user. */
export async function fetchHajjReminderRecipient(key: {
  registrationId: string;
  organizationId: string;
}): Promise<HajjReminderRecipient | null> {
  const { data, error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .select(`${RECIPIENT_COLUMNS}, submitted_at`)
    .eq('id', key.registrationId)
    .eq('organization_id', key.organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the registration', error);
  }
  return (data as unknown as HajjReminderRecipient | null) ?? null;
}
