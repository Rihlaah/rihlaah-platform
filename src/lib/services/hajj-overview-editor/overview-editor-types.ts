import type { HajjOverviewPrices } from '@/lib/types/hajj-packages-overview';

// The overview of one package as its editor shows it: the ids to edit, and the names that keep a
// hotel, airline or airport readable after it was deactivated in the catalogue.

export interface HajjOverviewEditorLeg {
  departureAirportId: string | null;
  departureAirportLabel: string | null;
  arrivalAirportId: string | null;
  arrivalAirportLabel: string | null;
  /** `HH:MM`. */
  departureTime: string | null;
  arrivalTime: string | null;
  arrivalDayOffset: number;
}

export interface HajjOverviewEditorStay {
  accommodationId: string;
  hotelName: string;
  cityId: string;
  cityName: string;
  checkInDate: string | null;
  checkOutDate: string | null;
}

export interface HajjOverviewEditorFlight {
  airlineId: string;
  airlineName: string;
  flightPrice: number | null;
  note: string | null;
  outbound: HajjOverviewEditorLeg;
  return: HajjOverviewEditorLeg;
  prices: HajjOverviewPrices;
}

export interface HajjOverviewEditorRecord {
  startDate: string | null;
  endDate: string | null;
  stays: HajjOverviewEditorStay[];
  flights: HajjOverviewEditorFlight[];
}
