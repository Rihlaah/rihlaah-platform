import type { HajjStepColumns } from './hajj-dashboard-rows';
import type { HajjStepProgress } from './hajj-dashboard-types';

/** Card #830: the columns of the two steps, as the browser receives them. */
export function stepProgressOf(
  row: HajjStepColumns,
  personCountMismatch: boolean,
): HajjStepProgress {
  return {
    packageCheckRequestedAt: row.package_check_requested_at,
    packageReminderCount: row.package_reminder_count,
    packageReportedAt: row.package_reported_at,
    reportedPersonCount: row.reported_person_count,
    detailsRequestedAt: row.details_requested_at,
    detailsReminderCount: row.details_reminder_count,
    detailsSubmittedAt: row.details_submitted_at,
    personCountMismatch,
  };
}
