// The entered nights against the nights the flights ask for (card #855), and the nights bar.

import { diffDateOnlyDays } from '@/lib/utils/time-zone/date-only';

import { automaticPickupOf, firstHotelNightOf, outboundLandingOf } from './wizard-logistics';

import type { TripCreationData } from './wizard-data';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

const hasLanding = (data: TripCreationData): boolean => {
  const landing = outboundLandingOf(data);
  return Boolean(landing.time && landing.date);
};

const enteredNights = (data: TripCreationData): number =>
  data.cities.reduce((sum, city) => sum + Math.max(city.nights, 0), 0);

/**
 * Nights from the first hotel night to the check-out for the return flight. Null without a landing
 * or a return flight. An edited check-out or transfer time does not count.
 */
export function neededNights(
  data: TripCreationData,
  settings: TripScheduleSettings,
): number | null {
  if (!hasLanding(data) || !data.terugvlucht[0]?.departure_time) {
    return null;
  }
  const checkOutDate = automaticPickupOf(data, settings).date;
  return diffDateOnlyDays(firstHotelNightOf(data, settings), checkOutDate);
}

/** Entered minus needed nights: negative = not assigned, positive = too many. */
export function nightsDifference(
  data: TripCreationData,
  settings: TripScheduleSettings,
): number | null {
  const needed = neededNights(data, settings);
  return needed === null ? null : enteredNights(data) - needed;
}

/** One block of the nights bar: the city that has the night, or null when nobody has. */
export interface NightBlock {
  cityIndex: number | null;
  /** The night lies after the check-out for the return flight. */
  isExtra: boolean;
}

export function nightBlocksOf(data: TripCreationData, needed: number): NightBlock[] {
  const owners = data.cities.flatMap((city, index) =>
    Array.from({ length: Math.max(city.nights, 0) }, () => index),
  );
  return Array.from({ length: Math.max(needed, owners.length, 0) }, (_, night) => ({
    cityIndex: owners[night] ?? null,
    isExtra: night >= needed,
  }));
}
