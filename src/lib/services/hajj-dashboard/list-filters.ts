import { type HajjRegistrationStatus, parseRegistrationStatus } from './registration-status';

// Cards #770 and #830: what the list can be narrowed to. The page URL, the list API and the export
// use the same parameters, so the three always show the same registrations.

/** How far the details (step 2) are; a registration without a reported package has none. */
export const HAJJ_DETAILS_STATES = ['not_requested', 'requested', 'submitted', 'complete'] as const;

export type HajjDetailsState = (typeof HAJJ_DETAILS_STATES)[number];

export interface HajjListFilter {
  status: HajjRegistrationStatus | null;
  /** Whether the customer (or the organiser) told which package was bought. */
  packageReported: boolean | null;
  detailsState: HajjDetailsState | null;
}

const YES = 'ja';
const NO = 'nee';

export function parseDetailsState(value: unknown): HajjDetailsState | null {
  return HAJJ_DETAILS_STATES.find((state) => state === value) ?? null;
}

function parseYesNo(value: string | null): boolean | null {
  return value === YES || value === NO ? value === YES : null;
}

export function readListFilter(params: URLSearchParams): HajjListFilter {
  return {
    status: parseRegistrationStatus(params.get('status')),
    packageReported: parseYesNo(params.get('pakket')),
    detailsState: parseDetailsState(params.get('gegevens')),
  };
}

export function writeListFilter(params: URLSearchParams, filter: Partial<HajjListFilter>): void {
  if (filter.status) {
    params.set('status', filter.status);
  }
  if (typeof filter.packageReported === 'boolean') {
    params.set('pakket', filter.packageReported ? YES : NO);
  }
  if (filter.detailsState) {
    params.set('gegevens', filter.detailsState);
  }
}
