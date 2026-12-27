import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';

import { parseDetailsState, parseListView } from './list-filters';
import { parseRegistrationStatus } from './registration-status';
import { stepProgressOf } from './step-progress';

import type {
  HajjCountRpcRow,
  HajjListRpcRow,
  HajjMissingRow,
  HajjSeasonRow,
} from './hajj-dashboard-rows';
import type {
  HajjDashboardSeason,
  HajjMissingItem,
  HajjRegistrationListRow,
  HajjViewCounts,
} from './hajj-dashboard-types';

// Card #683: database row -> what the browser may see. The storage paths stay on the server; only
// "is there a file" crosses over.

function fullName(firstName: string | null, lastName: string | null): string {
  return [firstName, lastName]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' ');
}

export function toDashboardSeason(row: HajjSeasonRow): HajjDashboardSeason {
  return {
    id: row.id,
    slug: row.slug,
    name: seasonDisplayLabel(row.label, row.expected_start_date),
    registrationCount: row.hajj_registrations?.[0]?.count ?? 0,
  };
}

export function toMissingItems(rows: HajjMissingRow[] | null): HajjMissingItem[] | null {
  return rows?.map((row) => ({ code: row.code, field: row.field ?? null })) ?? null;
}

function progressOf(row: HajjListRpcRow) {
  return {
    status: parseRegistrationStatus(row.status) ?? 'new',
    packageName: row.package_name,
    missing: toMissingItems(row.missing),
    changedByCustomer: row.changed_by_customer,
    detailsState: parseDetailsState(row.details_state),
    detailsFilled: row.details_filled,
    detailsTotal: row.details_total,
    ...stepProgressOf(row),
  };
}

export function toRegistrationListRow(row: HajjListRpcRow): HajjRegistrationListRow {
  const mainName = fullName(row.main_first_name, row.main_last_name);
  return {
    id: row.registration_id,
    registrationNumber: row.registration_number,
    name: mainName || fullName(row.contact_first_name, row.contact_last_name),
    email: row.contact_email,
    phone: row.contact_phone,
    travellerCount: row.reported_person_count ?? row.companion_count + 1,
    createdAt: row.created_at,
    ...progressOf(row),
  };
}

export function toViewCounts(rows: HajjCountRpcRow[]): HajjViewCounts {
  const counts: HajjViewCounts = {};
  for (const row of rows) {
    const view = parseListView(row.view);
    if (view) {
      counts[view] = {
        registrations: Number(row.registrations),
        travellers: Number(row.travellers),
      };
    }
  }
  return counts;
}
