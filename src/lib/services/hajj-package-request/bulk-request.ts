import type { HajjDetailsState } from '@/lib/services/hajj-dashboard/list-filters';
import type {
  HajjRegistrationStatus,
  HajjRequestStep,
} from '@/lib/services/hajj-dashboard/registration-status';

// Card #764: who a request for the picked registrations goes to. The dialog shows it beforehand and
// the server decides it again for each mail, with the same rule. No server-only imports.

/** The most registrations one request takes; the browser sends the rest after it. */
export const MAX_BULK_REQUESTS = 200;

export type HajjSkipReason =
  | 'package_reported'
  | 'package_not_reported'
  | 'no_package'
  | 'converted'
  | 'cancelled'
  | 'details_complete'
  | 'already_asked'
  | 'no_email'
  | 'not_found';

export interface HajjRequestCandidate {
  status: HajjRegistrationStatus;
  /** Null while no package is reported. */
  detailsState: HajjDetailsState | null;
  packageCheckRequestedAt: string | null;
  detailsRequestedAt: string | null;
}

const PACKAGE_CHECK_CLOSED: Partial<Record<HajjRegistrationStatus, HajjSkipReason>> = {
  package_bought: 'package_reported',
  converted: 'converted',
  cancelled: 'cancelled',
};
const DETAILS_CLOSED: Partial<Record<HajjRegistrationStatus, HajjSkipReason>> = {
  new: 'package_not_reported',
  no_package: 'no_package',
  converted: 'converted',
  cancelled: 'cancelled',
};

/** When the customer was asked for this step; null when never. */
export function askedAtOf(candidate: HajjRequestCandidate, step: HajjRequestStep): string | null {
  return step === 'details' ? candidate.detailsRequestedAt : candidate.packageCheckRequestedAt;
}

/** Why this customer gets no mail; null when they do. */
export function skipReasonOf(
  candidate: HajjRequestCandidate,
  { step, includeAsked }: { step: HajjRequestStep; includeAsked: boolean },
): HajjSkipReason | null {
  const closed = step === 'details' ? DETAILS_CLOSED : PACKAGE_CHECK_CLOSED;
  const reason = closed[candidate.status];
  if (reason) {
    return reason;
  }
  if (step === 'details' && candidate.detailsState === 'complete') {
    return 'details_complete';
  }
  return askedAtOf(candidate, step) && !includeAsked ? 'already_asked' : null;
}

export interface HajjRequestSplit<Row> {
  recipients: Row[];
  skipped: { row: Row; reason: HajjSkipReason }[];
}

/** Who gets the mail and who does not, before it is sent. */
export function splitRecipients<Row extends HajjRequestCandidate & { email: string }>(
  rows: Row[],
  choice: { step: HajjRequestStep; includeAsked: boolean },
): HajjRequestSplit<Row> {
  const split: HajjRequestSplit<Row> = { recipients: [], skipped: [] };
  for (const row of rows) {
    const reason = skipReasonOf(row, choice) ?? (row.email ? null : 'no_email');
    if (reason) {
      split.skipped.push({ row, reason });
    } else {
      split.recipients.push(row);
    }
  }
  return split;
}

export interface HajjBulkRequestLine {
  id: string;
  /** Null when the registration was not found. */
  registrationNumber: string | null;
  name: string;
  outcome: 'sent' | 'failed' | 'skipped';
  reason?: HajjSkipReason;
  /** With `already_asked`: when. */
  askedAt?: string;
}

export interface HajjBulkRequestResult {
  results: HajjBulkRequestLine[];
  /** The ids this request had no time for; send them again. */
  remaining: string[];
}
