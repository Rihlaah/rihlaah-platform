// What still has to be filled in before the organizer can go on from a step (card #853).

import { HAJJ_TRIP_TYPE } from '@/lib/utils/trip-type';

import { hasUnfetchedNumbers, isFlightSegmentComplete } from './flight-journey';
import { hasInvalidPrice, lacksCount, offeredRoomTypes } from './room-types';
import { outboundLandingOf, returnDepartureOf } from './wizard-logistics';

import type { Moment } from './moment';
import type { CityStay, TripCreationData } from './wizard-data';
import type { RoomCountMode } from '@/lib/utils/trip-schedule-settings';

export const WIZARD_STEPS = ['flights', 'stays', 'rooms', 'schedule'] as const;
export type WizardStep = (typeof WIZARD_STEPS)[number];

/** Message keys under trips.create.problems. */
export type StepProblem =
  | 'unfetchedFlights'
  | 'incompleteFlights'
  | 'returnBeforeLanding'
  | 'missingName'
  | 'incompleteStays'
  | 'missingTransport'
  | 'noRoomType'
  | 'invalidPrice'
  | 'missingRoomCount';

interface PlannedTrip {
  /** The planned trip, with the name that will be saved. */
  trip: TripCreationData;
  mode: RoomCountMode;
}

const momentKey = ({ date, time }: Moment): string => `${date}T${time}`;

const isStayComplete = (stay: CityStay): boolean =>
  Boolean(stay.city && stay.hotel_name && stay.nights > 0 && stay.upgrade_hotel_name !== '');

function flightsProblem({ trip }: PlannedTrip): StepProblem | null {
  if (hasUnfetchedNumbers(trip, 'heen') || hasUnfetchedNumbers(trip, 'terug')) {
    return 'unfetchedFlights';
  }
  const flights = [...trip.heenvlucht, ...trip.terugvlucht];
  if (!trip.start_date || !trip.end_date || !flights.every(isFlightSegmentComplete)) {
    return 'incompleteFlights';
  }
  if (momentKey(returnDepartureOf(trip)) < momentKey(outboundLandingOf(trip))) {
    return 'returnBeforeLanding';
  }
  return trip.trip_name.trim() ? null : 'missingName';
}

function staysProblem({ trip }: PlannedTrip): StepProblem | null {
  if (trip.cities.length === 0 || !trip.cities.every(isStayComplete)) {
    return 'incompleteStays';
  }
  const legs = trip.cities.slice(1).map((_, index) => trip.transportModes[index]);
  return legs.every((leg) => leg?.mode) ? null : 'missingTransport';
}

function roomsProblem({ trip, mode }: PlannedTrip): StepProblem | null {
  const offered = offeredRoomTypes(trip.room_types);
  if (offered.length === 0) {
    return 'noRoomType';
  }
  if (trip.trip_type !== HAJJ_TRIP_TYPE && offered.some(hasInvalidPrice)) {
    return 'invalidPrice';
  }
  return offered.some((offer) => lacksCount(offer, mode)) ? 'missingRoomCount' : null;
}

const PROBLEM_OF: Record<WizardStep, (planned: PlannedTrip) => StepProblem | null> = {
  flights: flightsProblem,
  stays: staysProblem,
  rooms: roomsProblem,
  schedule: () => null,
};

/** The first problem up to and including `step`, with the step it belongs to. */
export function firstProblem(
  planned: PlannedTrip,
  step: WizardStep,
): { step: WizardStep; problem: StepProblem } | null {
  for (const candidate of WIZARD_STEPS.slice(0, WIZARD_STEPS.indexOf(step) + 1)) {
    const problem = PROBLEM_OF[candidate](planned);
    if (problem) {
      return { step: candidate, problem };
    }
  }
  return null;
}
