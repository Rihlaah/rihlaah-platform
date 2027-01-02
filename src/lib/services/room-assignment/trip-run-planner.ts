import { planHotel } from './hotel-run-plan';
import { hotelPopulation, survivingPlacements } from './hotel-run-planner';
import { followTripRoommates, type HotelPlacements } from './trip-roommates';

import type { HotelRunInputs } from './hotel-run-loader';
import type { HotelRunPlan } from './hotel-run-planner';

/**
 * Card #866: plans every hotel of a trip, in the order of check-in, before anything is written.
 * What survives the run and what was planned so far tells the next hotel who the roommates are.
 */

export type HotelPlanAttempt = { plan: HotelRunPlan } | { error: unknown };

type PlacementsByHotel = Map<string, HotelPlacements>;

function planWithTripRoommates(inputs: HotelRunInputs, placed: PlacementsByHotel): HotelRunPlan {
  const otherHotels = [...placed]
    .filter(([accommodationId]) => accommodationId !== inputs.accommodationId)
    .map(([, placements]) => placements);
  const { pilgrims, roomTypePlaces } = inputs;
  const population = hotelPopulation(inputs);
  return planHotel({
    ...inputs,
    pilgrims: followTripRoommates({ ...population, pilgrims, roomTypePlaces, otherHotels }),
  });
}

/** One attempt per hotel, by its id; a hotel that cannot be planned does not stop the others. */
export function planTripHotels(hotels: HotelRunInputs[]): Map<string, HotelPlanAttempt> {
  const placed: PlacementsByHotel = new Map(
    hotels.map((inputs) => [inputs.accommodationId, survivingPlacements(inputs)]),
  );
  const attempts = new Map<string, HotelPlanAttempt>();
  for (const inputs of hotels) {
    const { accommodationId } = inputs;
    try {
      const plan = planWithTripRoommates(inputs, placed);
      const surviving = placed.get(accommodationId) ?? [];
      placed.set(accommodationId, [...surviving, ...plan.assignments]);
      attempts.set(accommodationId, { plan });
    } catch (error) {
      attempts.set(accommodationId, { error });
    }
  }
  return attempts;
}
