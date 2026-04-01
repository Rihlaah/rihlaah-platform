/**
 * Utility functions for trip status calculations
 */

export type TripStatus = 'gepland' | 'op_reis' | 'gearchiveerd';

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
    return 'gepland';
  } else if (end >= today) {
    return 'op_reis';
  } else {
    return 'gearchiveerd';
  }
};

/**
 * Get CSS classes for trip status badge
 * @param status - Trip status
 * @returns CSS classes for styling
 */
export const getTripStatusColor = (status: TripStatus): string => {
  switch (status) {
    case 'gepland':
      return 'bg-blue-100 text-blue-800';
    case 'op_reis':
      return 'bg-green-100 text-green-800';
    case 'gearchiveerd':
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
    case 'gepland':
      return 'Gepland';
    case 'op_reis':
      return 'Op reis';
    case 'gearchiveerd':
      return 'Gearchiveerd';
    default:
      return status;
  }
};
