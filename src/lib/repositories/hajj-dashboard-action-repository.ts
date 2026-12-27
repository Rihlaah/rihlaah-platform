import 'server-only';

import {
  type HajjRefusalCode,
  isHajjRefusalCode,
} from '@/lib/services/hajj-registration-actions/refusals';
import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type { HajjStatusAction } from '@/lib/services/hajj-dashboard/registration-status';
import type { SupabaseClient } from '@supabase/supabase-js';

// Card #770: the organiser's actions on a Hajj registration. The read takes the SIGNED-IN user's
// client, so RLS proves access; the writes use the service role and name the organisation.

const ACTION_COLUMNS = `id, status, registration_number, season_id, submitted_at, customer_updated_at,
  contact_first_name, contact_last_name, contact_email, room_type, package_check_requested_at,
  package_reminder_count, details_requested_at, details_reminder_count, details_submitted_at,
  season:hajj_seasons(slug, label, expected_start_date), package:hajj_packages(name),
  persons:hajj_registration_persons(id, sort_order, is_main_applicant, first_name, last_name, email,
    relationship, passport_expiry_date)`;

export interface HajjActionPerson {
  id: string;
  sort_order: number | null;
  is_main_applicant: boolean;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  relationship: string | null;
  passport_expiry_date: string | null;
}

export interface HajjActionRegistration {
  id: string;
  status: string;
  registration_number: string;
  season_id: string;
  submitted_at: string | null;
  customer_updated_at: string | null;
  contact_first_name: string;
  contact_last_name: string;
  contact_email: string;
  room_type: string | null;
  package_check_requested_at: string | null;
  package_reminder_count: number;
  details_requested_at: string | null;
  details_reminder_count: number;
  details_submitted_at: string | null;
  season: { slug: string; label: string; expected_start_date: string | null } | null;
  package: { name: string } | null;
  persons: HajjActionPerson[] | null;
}

export interface HajjRegistrationKey {
  registrationId: string;
  organizationId: string;
}

export type HajjRpcResult<T> =
  { ok: true; data: T } | { ok: false; code: HajjRefusalCode; details: string | null };

function failed(action: string, error: { message: string }): Error {
  return new Error(`Hajj registration: ${action} failed: ${error.message}`);
}

/** A raised business code comes back as a result; anything else is a failure. */
function rpcResult<T>(
  action: string,
  data: unknown,
  error: { message: string; details?: string | null } | null,
): HajjRpcResult<T> {
  if (!error) {
    return { ok: true, data: data as T };
  }
  if (isHajjRefusalCode(error.message)) {
    return { ok: false, code: error.message, details: error.details ?? null };
  }
  throw failed(action, error);
}

export async function fetchHajjActionRegistration(
  client: SupabaseClient,
  key: HajjRegistrationKey,
): Promise<HajjActionRegistration | null> {
  const { data, error } = await client
    .from('hajj_registrations')
    .select(ACTION_COLUMNS)
    .eq('id', key.registrationId)
    .eq('organization_id', key.organizationId)
    .maybeSingle();
  if (error) {
    throw failed('reading the registration', error);
  }
  return (data as unknown as HajjActionRegistration | null) ?? null;
}

export interface HajjStatusChange extends HajjRegistrationKey {
  action: HajjStatusAction;
  reason: string | null;
}

export interface HajjStatusRow {
  id: string;
  status: string;
  status_reason: string | null;
}

export async function setHajjRegistrationStatus(
  change: HajjStatusChange,
): Promise<HajjRpcResult<HajjStatusRow>> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_set_hajj_registration_status', {
    p_registration_id: change.registrationId,
    p_organization_id: change.organizationId,
    p_action: change.action,
    p_reason: change.reason,
  });
  return rpcResult('changing the status', data, error);
}

/** The list shows "changed by the customer" for changes after this moment. */
export async function markHajjRegistrationSeen(key: HajjRegistrationKey): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from('hajj_registrations')
    .update({ organizer_seen_at: new Date().toISOString() })
    .eq('id', key.registrationId)
    .eq('organization_id', key.organizationId);
  if (error) {
    throw failed('marking as seen', error);
  }
}

export interface HajjRegistrationSave extends HajjRegistrationKey {
  /** The shape of `rpc_update_hajj_registration`. */
  payload: object;
}

export async function updateHajjRegistration(
  save: HajjRegistrationSave,
): Promise<HajjRpcResult<unknown>> {
  const { data, error } = await getSupabaseAdmin().rpc('rpc_update_hajj_registration', {
    p_registration_id: save.registrationId,
    p_organization_id: save.organizationId,
    p_payload: save.payload,
  });
  return rpcResult('saving', data, error);
}
