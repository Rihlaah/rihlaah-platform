/**
 * Utility functions for trip status calculations
 */

export type TripStatus = 'planned' | 'on_trip' | 'archived';

/**
 * Calculate trip status based on start and end dates
 * @param startDate - Trip start date (ISO string)
 * @param endDate - Trip end date (ISO string)
 * @returns Calculated trip status
 */
export const calculateTripStatus = (startDate: string, endDate: string): TripStatus => {
  const today = new Date();
  today.setHours(0, 0, 0, 0); // Reset time to start of day

  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);

  const end = new Date(endDate);
  end.setHours(0, 0, 0, 0);

  if (start > today) {
    return 'planned';
  } else if (end >= today) {
    return 'on_trip';
  } else {
    return 'archived';
  }
};

/**
 * Get CSS classes for trip status badge
 * @param status - Trip status
 * @returns CSS classes for styling
 */
export const getTripStatusColor = (status: TripStatus): string => {
  switch (status) {
    case 'planned':
      return 'bg-blue-100 text-blue-800';
    case 'on_trip':
      return 'bg-green-100 text-green-800';
    case 'archived':
      return 'bg-gray-100 text-gray-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

/**
 * Get display text for trip status
 * @param status - Trip status
 * @returns Human-readable status text
 */
export const getTripStatusText = (status: TripStatus): string => {
  switch (status) {
    case 'planned':
      return 'Gepland';
    case 'on_trip':
      return 'Op reis';
    case 'archived':
      return 'Gearchiveerd';
    default:
      return status;
  }
};

export interface TripDateRange {
  start_date: string;
  end_date: string;
}

/**
 * Counts trips that are not archived, using the same date-derived status
 * (calculateTripStatus) as the trips list, trip detail page, and organizer
 * dashboard. The persisted `trips.status` column is only recalculated when
 * a trip's dates are edited, so it goes stale once a trip's end date has
 * simply passed — counting by date instead keeps "active" consistent with
 * what the organizer actually sees.
 */
export function countNonArchivedTrips(trips: TripDateRange[]): number {
  return trips.filter((trip) => calculateTripStatus(trip.start_date, trip.end_date) !== 'archived')
    .length;
}

const UNIQUE_VIOLATION_CODE = '23505';
const TRIP_CODE_CONSTRAINT_NAMES = ['trips_reiscode_key', 'trips_trip_code_key'];

/**
 * True when an insert error is a unique violation on the trip code. The column
 * was renamed reiscode -> trip_code but the constraint kept its old name, so
 * both names are accepted.
 */
export function isDuplicateTripCodeError(error: { code?: string; message?: string }): boolean {
  const message = error.message ?? '';
  return (
    error.code === UNIQUE_VIOLATION_CODE &&
    TRIP_CODE_CONSTRAINT_NAMES.some((name) => message.includes(name))
  );
}
