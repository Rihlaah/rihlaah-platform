import { getSupabaseAdmin } from '@/lib/supabase/admin';

import type {
  AppAccessMode,
  AppAccessPreview,
  AppStatus,
  NoAccessReason,
  PilgrimAppStatus,
} from '@/lib/types/app-access';

// Cards #825 to #827: reads of the access rule. Service role only: the caller checks the company.

interface AppStatusRow {
  trip_id: string;
  pilgrim_id: string;
  user_id: string | null;
  status: AppStatus;
  reason: NoAccessReason | null;
  access_from: string | null;
  invited_at: string | null;
  opened_at: string | null;
  via_name: string | null;
}

export type AppStatusScope = { tripId: string } | { bookingId: string } | { pilgrimId: string };

const PAGE_SIZE = 1000;

function toAppStatus(row: AppStatusRow): PilgrimAppStatus {
  return {
    tripId: row.trip_id,
    pilgrimId: row.pilgrim_id,
    userId: row.user_id,
    status: row.status,
    reason: row.reason,
    accessFrom: row.access_from,
    invitedAt: row.invited_at,
    openedAt: row.opened_at,
    viaName: row.via_name,
  };
}

function scopeParams(scope: AppStatusScope) {
  return {
    p_trip_id: 'tripId' in scope ? scope.tripId : null,
    p_booking_id: 'bookingId' in scope ? scope.bookingId : null,
    p_pilgrim_id: 'pilgrimId' in scope ? scope.pilgrimId : null,
  };
}

/** The app status of every pilgrim of a trip or booking, or of one pilgrim on all their trips. */
export async function fetchAppStatuses(
  organizationId: string,
  scope: AppStatusScope,
): Promise<PilgrimAppStatus[]> {
  const rows: AppStatusRow[] = [];
  for (;;) {
    const { data, error } = await getSupabaseAdmin()
      .rpc('rpc_app_statuses', { p_organization_id: organizationId, ...scopeParams(scope) })
      .order('trip_pilgrim_id')
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`rpc_app_statuses failed: ${error.code}`);
    }
    const page = (data ?? []) as AppStatusRow[];
    rows.push(...page);
    if (page.length < PAGE_SIZE) {
      return rows.map(toAppStatus);
    }
  }
}

export async function previewTripAppAccess(
  tripId: string,
  setting: { mode: AppAccessMode; daysBefore: number },
): Promise<AppAccessPreview> {
  const { data, error } = await getSupabaseAdmin()
    .rpc('rpc_preview_trip_app_access', {
      p_trip_id: tripId,
      p_mode: setting.mode,
      p_days_before: setting.daysBefore,
    })
    .single();
  if (error) {
    throw new Error(`rpc_preview_trip_app_access failed: ${error.code}`);
  }
  const row = data as {
    mail_accounts: number;
    losing_pilgrims: number;
    regaining_pilgrims: number;
  };
  return {
    mailAccounts: row.mail_accounts,
    losingPilgrims: row.losing_pilgrims,
    regainingPilgrims: row.regaining_pilgrims,
  };
}
