import type { HajjRoomType } from '@/lib/validations/hajj-package.schema';

// The packages overview of the public Hajj page ("Hadjpakketten"): per Nusuk package the hotels,
// flights and prices per room type. All prices are in Saudi riyal. A package id is the only
// database id that leaves the platform: the client sites use it for their anchors.

export const HAJJ_OVERVIEW_CURRENCY = 'SAR';

export interface HajjOverviewStay {
  city: string;
  hotelName: string;
  stars: number | null;
  imageUrl: string | null;
  distanceToMosqueMeters: number | null;
  checkInDate: string | null;
  checkOutDate: string | null;
}

/** One way of a flight. Times are `HH:MM`, the clock time at the airport. */
export interface HajjOverviewLeg {
  departureCity: string | null;
  departureIata: string | null;
  departureTime: string | null;
  arrivalCity: string | null;
  arrivalIata: string | null;
  arrivalTime: string | null;
  arrivalDayOffset: number;
}

export type HajjOverviewPrices = Partial<Record<HajjRoomType, number>>;

/** One airline option of a package, with its price per room type. */
export interface HajjOverviewFlight {
  airline: string;
  airlineIata: string | null;
  /** The airline's logo, a small square image. */
  airlineImageUrl: string | null;
  flightPrice: number | null;
  note: string | null;
  outbound: HajjOverviewLeg | null;
  return: HajjOverviewLeg | null;
  /** Only the room types with a price. */
  prices: HajjOverviewPrices;
}

export interface HajjOverviewPackage {
  id: string;
  name: string;
  category: string | null;
  startDate: string | null;
  endDate: string | null;
  stays: HajjOverviewStay[];
  flights: HajjOverviewFlight[];
}

export interface HajjPackagesOverview {
  currency: typeof HAJJ_OVERVIEW_CURRENCY;
  /** Every room type with a price in any listed package, largest first. */
  roomTypes: HajjRoomType[];
  items: HajjOverviewPackage[];
}
