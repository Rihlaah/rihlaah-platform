// Card #855: the entered nights against the nights the flights ask for. Derived from the form as it
// stands, so it does not wait for the wizard's logistics.

import { diffDateOnlyDays } from '@/lib/utils/time-zone/date-only';

import {
  firstHotelNightOf,
  outboundLandingOf,
  returnJourneyOf,
  type TripCreationData,
} from './wizard-logistics';

const hasLanding = (data: TripCreationData): boolean =>
  Boolean(data.heenvlucht.at(-1)?.arrival_time) && Boolean(outboundLandingOf(data).date);

const enteredNights = (data: TripCreationData): number =>
  data.cities.slice(0, data.city_count).reduce((sum, city) => sum + Math.max(city.nights, 0), 0);

/**
 * Entered nights minus the nights from the first hotel night to the check-out for the return
 * flight: negative = nights not assigned, positive = too many. Null without a landing or a return
 * flight. An edited check-out or transfer time does not count.
 */
export function nightsDifference(data: TripCreationData, cutoff: string): number | null {
  if (!hasLanding(data) || !data.terugvlucht[0]?.departure_time) {
    return null;
  }
  const checkOutDate = returnJourneyOf(data).pickup.date;
  const needed = diffDateOnlyDays(firstHotelNightOf(data, cutoff), checkOutDate);
  return needed === null ? null : enteredNights(data) - needed;
}
