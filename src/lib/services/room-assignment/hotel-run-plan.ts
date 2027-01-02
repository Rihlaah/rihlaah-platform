import { bookingsDecideRooms } from '@/lib/utils/room-count-mode';

import { planHotelAssignment } from './hotel-run-planner';
import { findNeededRooms } from './needed-rooms';

import type { HotelRunInputs } from './hotel-run-loader';
import type { HotelRunPlan } from './hotel-run-planner';

/** The plan of one hotel; when the bookings decide the rooms it includes the missing rooms. */
export function planHotel(inputs: HotelRunInputs): HotelRunPlan {
  if (!bookingsDecideRooms(inputs.roomCountMode)) {
    return planHotelAssignment(inputs);
  }
  const roomsToAdd = findNeededRooms(inputs);
  const roomRows = [...inputs.roomRows, ...roomsToAdd];
  return { ...planHotelAssignment({ ...inputs, roomRows }), roomsToAdd };
}
