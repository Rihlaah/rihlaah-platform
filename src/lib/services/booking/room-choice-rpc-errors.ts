import { BookingValidationError } from './booking-errors';

/**
 * Card #865: the room refusals of rpc_complete_booking_with_pilgrims and
 * rpc_save_booking_draft, raised as `ROOM_CHOICE_FULL` and `ROOM_CHOICE_INVALID`.
 */
export const ROOM_CHOICE_RPC_ERRORS: ReadonlyArray<{ marker: string; build: () => Error }> = [
  {
    marker: 'ROOM_CHOICE_FULL',
    build: () => new BookingValidationError({ key: 'public.completeProfile.api.roomChoiceFull' }),
  },
  {
    marker: 'ROOM_CHOICE_INVALID',
    build: () =>
      new BookingValidationError({ key: 'public.completeProfile.api.roomChoiceInvalid' }),
  },
];
