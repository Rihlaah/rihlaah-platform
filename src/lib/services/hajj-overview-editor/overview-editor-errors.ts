import {
  HajjPackageRepositoryError,
  packageWriteFailure,
} from '@/lib/services/hajj-packages/hajj-package-errors';
import { OrganizerNotFoundError } from '@/lib/services/organizer/organizer-service-errors';

// What `rpc_save_hajj_package_overview` refuses, by the code it raises.

/** The list of the form a refusal is about; null when it is about the whole form. */
const REJECTED_FIELDS = {
  TOO_MANY_STAYS: 'stays',
  TOO_MANY_FLIGHTS: 'flights',
  ACCOMMODATION_NOT_FOUND: 'stays',
  AIRLINE_NOT_FOUND: 'flights',
  AIRPORT_NOT_FOUND: 'flights',
  INVALID_PAYLOAD: null,
} as const;

export type HajjOverviewRejection = keyof typeof REJECTED_FIELDS;

const REJECTIONS = Object.keys(REJECTED_FIELDS) as HajjOverviewRejection[];
const PACKAGE_GONE = 'PACKAGE_NOT_FOUND';

export class HajjOverviewRejectedError extends Error {
  readonly reason: HajjOverviewRejection;
  readonly field: 'stays' | 'flights' | null;

  constructor(reason: HajjOverviewRejection) {
    super(reason);
    this.name = 'HajjOverviewRejectedError';
    this.reason = reason;
    this.field = REJECTED_FIELDS[reason];
  }
}

/** What a failed save means; anything unknown is passed on. */
export function overviewSaveFailure(error: unknown): unknown {
  if (!(error instanceof HajjPackageRepositoryError)) {
    return error;
  }
  if (error.message.includes(PACKAGE_GONE)) {
    return new OrganizerNotFoundError(PACKAGE_GONE);
  }
  const reason = REJECTIONS.find((code) => error.message.includes(code));
  return reason ? new HajjOverviewRejectedError(reason) : packageWriteFailure(error);
}
