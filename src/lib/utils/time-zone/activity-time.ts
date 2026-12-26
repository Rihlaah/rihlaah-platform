/** The category (`activities.activity_type`) a flight programme item has. */
export const FLIGHT_ACTIVITY_TYPE = 'Vlucht';

export function isFlightActivity(activityType: string | null | undefined): boolean {
  return activityType === FLIGHT_ACTIVITY_TYPE;
}
