// Card #771/#773: `status_reason` holds either a code the database writes or the words the organiser
// typed when changing the status.

const REASON_KEYS: Record<string, string> = {
  customer: 'customer',
  wrong_trip: 'wrongTrip',
  dropped_out: 'droppedOut',
  trip_deleted: 'tripDeleted',
  pilgrim_deleted: 'pilgrimDeleted',
};

const UNKNOWN_KEY = 'unknown';

// A code of the database: lower case words joined by underscores. Typed words do not look like that.
const CODE_SHAPE = /^[a-z0-9]+(?:_[a-z0-9]+)+$/;

/** The message key (under `hajj.dashboard.reason`) of a code; null for the organiser's own words. */
export function statusReasonKeyOf(reason: string): string | null {
  if (Object.hasOwn(REASON_KEYS, reason)) {
    return REASON_KEYS[reason];
  }
  return CODE_SHAPE.test(reason) ? UNKNOWN_KEY : null;
}
