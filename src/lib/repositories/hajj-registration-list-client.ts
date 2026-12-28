import { fetchHajjDashboard } from '@/lib/repositories/hajj-dashboard-client';
import { type HajjListFilter, writeListFilter } from '@/lib/services/hajj-dashboard/list-filters';

import type {
  HajjRegistrationListResult,
  HajjRegistrationListRow,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

// Card #764: the registrations list as the browser reads it, one page or all of them.

const LIST_PATH = '/api/organizer/hajj/registrations';

export interface HajjListFilters extends HajjListFilter {
  season: string | null;
  search: string;
  page: number;
}

function listUrl(filters: HajjListFilters): string {
  const params = new URLSearchParams();
  if (filters.season) {
    params.set('season', filters.season);
  }
  if (filters.search) {
    params.set('q', filters.search);
  }
  writeListFilter(params, filters);
  params.set('page', String(filters.page));
  return `${LIST_PATH}?${params.toString()}`;
}

export function fetchRegistrationPage(
  filters: HajjListFilters,
): Promise<HajjRegistrationListResult> {
  return fetchHajjDashboard<HajjRegistrationListResult>(listUrl(filters));
}

/** Every registration of a filter, page after page. */
export async function fetchAllRegistrations(
  filters: Omit<HajjListFilters, 'page'>,
): Promise<HajjRegistrationListRow[]> {
  const rows = new Map<string, HajjRegistrationListRow>();
  for (let page = 1, pageCount = 1; page <= pageCount; page += 1) {
    const result = await fetchRegistrationPage({ ...filters, page });
    result.rows.forEach((row) => rows.set(row.id, row));
    pageCount = Math.ceil(result.total / result.pageSize);
  }
  return [...rows.values()];
}
