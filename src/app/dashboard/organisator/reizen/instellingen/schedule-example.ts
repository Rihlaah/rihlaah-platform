// The example trip next to the times: lands 02:40 in Medina and flies home at 08:00.

import { proposedFirstNight } from '@/lib/utils/hotel-night';
import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from '@/lib/utils/time-zone/time-constants';

import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

const LANDING = { date: '2000-01-02', time: '02:40' };
const RETURN_FLIGHT_TIME = '08:00';

export type ExampleTransport = 'bus' | 'train';

type ExampleHeading = 'arrival' | 'between' | 'return';

type ExampleLabel =
  | 'landing'
  | 'busToHotel'
  | 'checkIn'
  | 'checkInNightBefore'
  | 'checkOutMedina'
  | 'busToMecca'
  | 'busToStation'
  | 'trainToMecca'
  | 'checkInMecca'
  | 'checkOutMecca'
  | 'busToAirport'
  | 'flightHome';

export interface ExampleLine {
  time: string;
  /** Key under `trips.settings.defaults.preview`. */
  label: ExampleLabel;
}

export interface ExampleSection {
  heading: ExampleHeading;
  lines: ExampleLine[];
}

function clockAfter(time: string, minutes: number): string {
  const [hours, rest] = time.split(':').map(Number);
  const total = hours * MINUTES_PER_HOUR + rest + minutes;
  const ofDay = ((total % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hh = String(Math.floor(ofDay / MINUTES_PER_HOUR)).padStart(2, '0');
  return `${hh}:${String(ofDay % MINUTES_PER_HOUR).padStart(2, '0')}`;
}

function arrivalLines(settings: TripScheduleSettings): ExampleLine[] {
  const bus = clockAfter(LANDING.time, settings.arrivalTransferAfterLandingMinutes);
  const countsNightBefore = proposedFirstNight(LANDING, settings.firstNightCutoff) !== LANDING.date;
  return [
    { time: LANDING.time, label: 'landing' },
    { time: bus, label: 'busToHotel' },
    {
      time: clockAfter(bus, settings.checkInAfterTransferMinutes),
      label: countsNightBefore ? 'checkInNightBefore' : 'checkIn',
    },
  ];
}

function busLines(settings: TripScheduleSettings): ExampleLine[] {
  const departure = settings.intercityDepartureTime;
  return [
    {
      time: clockAfter(departure, -settings.checkOutBeforeDepartureMinutes),
      label: 'checkOutMedina',
    },
    { time: departure, label: 'busToMecca' },
    { time: clockAfter(departure, settings.busToCheckInMinutes), label: 'checkInMecca' },
  ];
}

function trainLines(settings: TripScheduleSettings): ExampleLine[] {
  const train = settings.intercityDepartureTime;
  const toStation = clockAfter(train, -settings.trainStationTransferBeforeMinutes);
  const toHotel = clockAfter(train, settings.trainToHotelTransferMinutes);
  return [
    {
      time: clockAfter(toStation, -settings.checkOutBeforeDepartureMinutes),
      label: 'checkOutMedina',
    },
    { time: toStation, label: 'busToStation' },
    { time: train, label: 'trainToMecca' },
    { time: toHotel, label: 'busToHotel' },
    { time: clockAfter(toHotel, settings.stationToCheckInMinutes), label: 'checkInMecca' },
  ];
}

function returnLines(settings: TripScheduleSettings): ExampleLine[] {
  const bus = clockAfter(RETURN_FLIGHT_TIME, -settings.airportTransferBeforeFlightMinutes);
  return [
    { time: clockAfter(bus, -settings.checkOutBeforeDepartureMinutes), label: 'checkOutMecca' },
    { time: bus, label: 'busToAirport' },
    { time: RETURN_FLIGHT_TIME, label: 'flightHome' },
  ];
}

export function scheduleExample(
  settings: TripScheduleSettings,
  transport: ExampleTransport,
): ExampleSection[] {
  return [
    { heading: 'arrival', lines: arrivalLines(settings) },
    {
      heading: 'between',
      lines: transport === 'bus' ? busLines(settings) : trainLines(settings),
    },
    { heading: 'return', lines: returnLines(settings) },
  ];
}
