'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { isTripUrgent } from '@/lib/visa/visa-board-logic';

import type { VisaBoardTrip } from '@/lib/types/visa-board';

type ExpandedOverrides = Record<string, boolean>;

/** Expanded by default: the first (soonest) trip and every urgent trip. */
function isExpandedByDefault(trip: VisaBoardTrip, index: number): boolean {
  return index === 0 || isTripUrgent(trip);
}

/** Forces the `?trip=` section open once the board has loaded and scrolls to it. */
function useTripDeepLink(
  deepLinkTripId: string | null,
  trips: VisaBoardTrip[],
  expand: (tripId: string) => void,
) {
  const handledRef = useRef(false);
  const isTripLoaded = trips.some((trip) => trip.tripId === deepLinkTripId);
  useEffect(() => {
    if (handledRef.current || !deepLinkTripId || !isTripLoaded) {
      return;
    }
    handledRef.current = true;
    expand(deepLinkTripId);
    requestAnimationFrame(() => {
      const section = document.getElementById(`trip-${deepLinkTripId}`);
      section?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    });
  }, [deepLinkTripId, isTripLoaded, expand]);
}

/** Expanded/collapsed state per trip section, including the deep link. */
export function useTripSections(trips: VisaBoardTrip[], deepLinkTripId: string | null) {
  const [overrides, setOverrides] = useState<ExpandedOverrides>({});
  const defaults = useMemo(
    () => new Map(trips.map((trip, index) => [trip.tripId, isExpandedByDefault(trip, index)])),
    [trips],
  );
  const isExpanded = (tripId: string) => overrides[tripId] ?? defaults.get(tripId) ?? false;
  const toggle = (tripId: string) =>
    setOverrides((previous) => ({ ...previous, [tripId]: !isExpanded(tripId) }));
  const expand = useMemo(
    () => (tripId: string) => setOverrides((previous) => ({ ...previous, [tripId]: true })),
    [],
  );
  useTripDeepLink(deepLinkTripId, trips, expand);
  return { isExpanded, toggle };
}
