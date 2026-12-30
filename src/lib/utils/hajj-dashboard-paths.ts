import {
  type HajjListFilter,
  readListFilter,
  writeListFilter,
} from '@/lib/services/hajj-dashboard/list-filters';
import {
  type HajjPotentialTab,
  parsePotentialStatus,
} from '@/lib/services/hajj-potentials/potential-types';

// Card #683: paths of the organiser Hajj dashboard. Kept free of server-only imports so the pages,
// the table links and the e-mail links all use the same functions.

export const HAJJ_DASHBOARD_LIST_PATH = '/dashboard/organisator/hadj';
export const HAJJ_ANALYTICS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/analytics`;
/** Card #766: the Hajj trips of the organisation. */
export const HAJJ_TRIPS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/reizen`;

/** Card #860: what visitors typed without sending the form. */
export const HAJJ_POTENTIALS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/potentials`;

/** The page of one trip (card #770: where a converted registration was placed). */
export function buildHajjTripHref(tripId: string): string {
  return `/dashboard/organisator/reizen/${tripId}`;
}

export function hajjRegistrationDashboardPath(registrationId: string): string {
  return `${HAJJ_DASHBOARD_LIST_PATH}/registraties/${registrationId}`;
}

export interface HajjListState extends Partial<HajjListFilter> {
  season?: string | null;
  search?: string;
  /** 1-based; page 1 is left out of the URL. */
  page?: number;
}

/** The list URL with its state: `?seizoen=<slug>&q=…&status=new&pagina=2`; the default tab is left out. */
export function buildHajjListHref(state: HajjListState): string {
  const params = new URLSearchParams();
  if (state.season) {
    params.set('seizoen', state.season);
  }
  if (state.search?.trim()) {
    params.set('q', state.search.trim());
  }
  writeListFilter(params, state);
  if (state.page && state.page > 1) {
    params.set('pagina', String(state.page));
  }
  const query = params.toString();
  return query ? `${HAJJ_DASHBOARD_LIST_PATH}?${query}` : HAJJ_DASHBOARD_LIST_PATH;
}

export function parseHajjListParams(params: URLSearchParams): Required<HajjListState> {
  const page = Number(params.get('pagina'));
  return {
    season: params.get('seizoen') || null,
    search: params.get('q') ?? '',
    ...readListFilter(params),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function hajjPotentialDashboardPath(potentialId: string): string {
  return `${HAJJ_POTENTIALS_PATH}/${potentialId}`;
}

export interface HajjPotentialsState {
  season?: string | null;
  search?: string;
  tab?: HajjPotentialTab;
  /** 1-based; page 1 is left out of the URL. */
  page?: number;
}

/** `?seizoen=<slug>&q=…&status=handled&pagina=2`; the tab "all" is left out. */
export function buildHajjPotentialsHref(state: HajjPotentialsState): string {
  const params = new URLSearchParams();
  if (state.season) {
    params.set('seizoen', state.season);
  }
  if (state.search?.trim()) {
    params.set('q', state.search.trim());
  }
  if (state.tab && state.tab !== 'all') {
    params.set('status', state.tab);
  }
  if (state.page && state.page > 1) {
    params.set('pagina', String(state.page));
  }
  const query = params.toString();
  return query ? `${HAJJ_POTENTIALS_PATH}?${query}` : HAJJ_POTENTIALS_PATH;
}

export function parseHajjPotentialsParams(params: URLSearchParams): Required<HajjPotentialsState> {
  const page = Number(params.get('pagina'));
  return {
    season: params.get('seizoen') || null,
    search: params.get('q') ?? '',
    tab: parsePotentialStatus(params.get('status')) ?? 'all',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

/** The heading of the form on the detail page; "Gegevens wijzigen" goes there. */
export const HAJJ_EDIT_HEADING_ID = 'hajj-edit';
