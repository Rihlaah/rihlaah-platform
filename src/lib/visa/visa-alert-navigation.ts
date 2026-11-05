import { buildVisaBoardTripUrl, VISA_START_ALERT_TITLE } from '@/lib/visa/visa-labels';

interface NavigableAlert {
  title?: string | null;
  trip_id?: string | null;
  pilgrim_id?: string | null;
  action_link: string | null;
}

/**
 * Where a click on an alert leads. The "start the visa procedure" alert opens the visa
 * board on its trip (computed here so alerts created before card #589 follow along);
 * every other alert keeps its stored link.
 */
export function resolveAlertNavigationTarget(alert: NavigableAlert): string | null {
  if (alert.title === VISA_START_ALERT_TITLE && alert.trip_id) {
    return buildVisaBoardTripUrl(alert.trip_id, alert.pilgrim_id ?? undefined);
  }
  return alert.action_link;
}
