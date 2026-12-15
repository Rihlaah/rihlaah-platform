import { BookingRefusalError } from './booking-errors';

/**
 * Card #735: the spoken-language refusals of rpc_complete_booking_with_pilgrims.
 * The backend raises `SPOKEN_LANGUAGE_REQUIRED: <booking_pilgrim_id>`,
 * `SPOKEN_LANGUAGE_INVALID: <booking_pilgrim_id>` and
 * `SPOKEN_LANGUAGE_NOT_OFFERED: <code>`.
 */
const ARGUMENT_AFTER_MARKER = /: ([0-9A-Za-z-]+)/;

function argumentOf(message: string): string | null {
  return ARGUMENT_AFTER_MARKER.exec(message)?.[1] ?? null;
}

function personRefusal(code: 'SPOKEN_LANGUAGE_REQUIRED' | 'SPOKEN_LANGUAGE_INVALID') {
  return (message: string) => {
    const personId = argumentOf(message);
    return new BookingRefusalError(code, { booking_pilgrim_ids: personId ? [personId] : [] });
  };
}

function notOfferedRefusal(message: string): BookingRefusalError {
  return new BookingRefusalError('SPOKEN_LANGUAGE_NOT_OFFERED', { language: argumentOf(message) });
}

export const SPOKEN_LANGUAGE_RPC_ERRORS: ReadonlyArray<{
  marker: string;
  build: (message: string) => Error;
}> = [
  { marker: 'SPOKEN_LANGUAGE_REQUIRED', build: personRefusal('SPOKEN_LANGUAGE_REQUIRED') },
  { marker: 'SPOKEN_LANGUAGE_INVALID', build: personRefusal('SPOKEN_LANGUAGE_INVALID') },
  { marker: 'SPOKEN_LANGUAGE_NOT_OFFERED', build: notOfferedRefusal },
];
