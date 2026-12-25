import {
  type HajjRegistrationStatus,
  parseRegistrationStatus,
} from '@/lib/services/hajj-dashboard/registration-status';

// Card #683: paths of the organiser Hajj dashboard. Kept free of server-only imports so the pages,
// the table links and the e-mail links all use the same functions.

export const HAJJ_DASHBOARD_LIST_PATH = '/dashboard/organisator/hadj';
export const HAJJ_ANALYTICS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/analytics`;
/** Card #766: the Hajj trips of the organisation. */
export const HAJJ_TRIPS_PATH = `${HAJJ_DASHBOARD_LIST_PATH}/reizen`;

/** The page of one trip (card #770: where a converted registration was placed). */
export function buildHajjTripHref(tripId: string): string {
  return `/dashboard/organisator/reizen/${tripId}`;
}

export function hajjRegistrationDashboardPath(registrationId: string): string {
  return `${HAJJ_DASHBOARD_LIST_PATH}/registraties/${registrationId}`;
}

export interface HajjListState {
  season?: string | null;
  search?: string;
  status?: HajjRegistrationStatus | null;
  /** 1-based; page 1 is left out of the URL. */
  page?: number;
}

/** The list URL with its state: `?seizoen=<slug>&q=…&status=new&pagina=2`. */
export function buildHajjListHref(state: HajjListState): string {
  const params = new URLSearchParams();
  if (state.season) {
    params.set('seizoen', state.season);
  }
  if (state.search?.trim()) {
    params.set('q', state.search.trim());
  }
  if (state.status) {
    params.set('status', state.status);
  }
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
    status: parseRegistrationStatus(params.get('status')),
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}
