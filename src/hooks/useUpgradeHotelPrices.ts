'use client';

import { useEffect, useState } from 'react';

import { fetchUpgradePrices } from '@/lib/repositories/upgrade-hotel-repository';

/**
 * Price per person of each upgrade hotel of a trip (card #801). A trip without upgrade hotels
 * reads nothing; `refreshKey` reads again after the extras may have changed.
 */
export function useUpgradeHotelPrices(
  tripId: string | undefined,
  hasUpgradeHotels: boolean,
  refreshKey: string,
): Map<string, number> {
  const [prices, setPrices] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    if (!tripId || !hasUpgradeHotels) {
      return;
    }
    let active = true;
    void fetchUpgradePrices(tripId).then((found) => {
      if (active) {
        setPrices(found);
      }
    });
    return () => {
      active = false;
    };
  }, [tripId, hasUpgradeHotels, refreshKey]);

  return prices;
}
