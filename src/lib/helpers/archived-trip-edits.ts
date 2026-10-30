/**
 * Card #562: on an archived trip (see `isTripArchived`) the organizer may only
 * rename it. Dates and every other trip field stay locked.
 */

const ARCHIVED_TRIP_EDITABLE_FIELDS: readonly string[] = ['trip_name'];

/** True when `update` only touches the fields an archived trip may change. */
export function isArchivedTripUpdateAllowed(update: Record<string, unknown>): boolean {
  const fields = Object.keys(update);
  return (
    fields.length > 0 && fields.every((field) => ARCHIVED_TRIP_EDITABLE_FIELDS.includes(field))
  );
}

/** The rename payload for an archived trip, or null when there is nothing to save. */
export function buildArchivedTripNameUpdate(
  draftName: string | undefined,
  currentName: string,
): { trip_name: string } | null {
  if (!draftName?.trim() || draftName === currentName) {
    return null;
  }
  return { trip_name: draftName };
}
