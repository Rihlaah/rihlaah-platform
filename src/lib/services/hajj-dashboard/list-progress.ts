import type { HajjRegistrationListRow } from './hajj-dashboard-types';

// Card #764: how far a registration is, as the bar of four steps and the one line under it.

export const PROGRESS_STEPS = 4;

export type HajjProgressLine =
  | 'packageNotAsked'
  | 'packageAsked'
  | 'detailsNotAsked'
  | 'detailsAsked'
  | 'detailsSubmitted'
  | 'complete'
  | 'completeWithoutTrip'
  | 'converted'
  | 'noPackage'
  | 'cancelled';

export interface HajjListProgress {
  /** How many of the four steps are done. */
  done: number;
  /** `closed` shows the bar in grey. */
  tone: 'idle' | 'waiting' | 'ready' | 'closed';
  line: HajjProgressLine;
}

type ProgressRow = Pick<
  HajjRegistrationListRow,
  'status' | 'detailsState' | 'packageCheckRequestedAt' | 'missing'
>;

const REGISTERED = 1;
const PACKAGE_KNOWN = 2;
const DETAILS_KNOWN = 3;
const TRIP_MISSING = 'PACKAGE_TRIP_MISSING';

function detailsProgress({ detailsState, missing }: ProgressRow): HajjListProgress {
  switch (detailsState) {
    case 'complete':
      return missing?.some((item) => item.code === TRIP_MISSING)
        ? { done: DETAILS_KNOWN, tone: 'waiting', line: 'completeWithoutTrip' }
        : { done: DETAILS_KNOWN, tone: 'ready', line: 'complete' };
    case 'submitted':
      return { done: PACKAGE_KNOWN, tone: 'waiting', line: 'detailsSubmitted' };
    case 'requested':
      return { done: PACKAGE_KNOWN, tone: 'waiting', line: 'detailsAsked' };
    default:
      return { done: PACKAGE_KNOWN, tone: 'idle', line: 'detailsNotAsked' };
  }
}

export function listProgressOf(row: ProgressRow): HajjListProgress {
  switch (row.status) {
    case 'package_bought':
      return detailsProgress(row);
    case 'converted':
      return { done: PROGRESS_STEPS, tone: 'ready', line: 'converted' };
    case 'no_package':
      return { done: REGISTERED, tone: 'closed', line: 'noPackage' };
    case 'cancelled':
      return { done: REGISTERED, tone: 'closed', line: 'cancelled' };
    default:
      return row.packageCheckRequestedAt
        ? { done: REGISTERED, tone: 'waiting', line: 'packageAsked' }
        : { done: REGISTERED, tone: 'idle', line: 'packageNotAsked' };
  }
}
