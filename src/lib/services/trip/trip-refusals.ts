import { dutchText } from '@/lib/i18n/dutch-text';
import { knownMessages } from '@/lib/i18n/known-messages';

import type { Translate } from '@/lib/i18n/translate';

/**
 * Stable codes + Dutch copy for refused trip writes (DECISIONS §B).
 * Every refusal answers `{ code, error }`; never provider/DB text.
 *
 * Card #703: the Dutch copy is read from the nl catalog (trips.refusals). A
 * route or action answers in the language of the request through
 * localizeRefusalText; a screen shows an error held in state the same way.
 */

const refusalText = dutchText('trips.refusals');

const refusalMessages = knownMessages('trips.refusals', [
  'archived',
  'endDateInPast',
  'guideNotFound',
  'nameExists',
  'hajjModuleDisabled',
  'createFailed',
  'roomFull',
  'roomMenOnly',
  'roomWomenOnly',
  'otherHotelBooked',
  'roommatesApart',
  'roommatesWithoutRoom',
  'noEmptyRoomOfType',
  'guideNotOnTrip',
  'guideAlreadyInRoom',
  'guideGenderUnknown',
  'organizerNotOnTrip',
  'organizerAlreadyInRoom',
  'forbidden',
  'generic',
  'noPilgrimsToAssign',
  'noRoomAccess',
  'reconcileFailed',
  'editConflict',
  'pilgrimHajj',
  'roomCountModeLocked',
]);

/** A known refusal text in the language of `translate` (namespace trips.refusals); unknown text unchanged. */
export function localizeRefusalText(message: string, translate: Translate): string {
  return refusalMessages.translate(message, translate);
}

/** A refusal answered in the language of `translate` (namespace trips.refusals). */
export function localizeRefusal<Refusal extends { error: string }>(
  refusal: Refusal,
  translate: Translate,
): Refusal {
  return { ...refusal, error: localizeRefusalText(refusal.error, translate) };
}

/** The Dutch text of a refusal that is not parametric, by its catalog key. */
export const REFUSAL_DUTCH_TEXT = refusalMessages.dutch;

export const TRIP_ARCHIVED_CODE = 'TRIP_ARCHIVED';
export const TRIP_ARCHIVED_MESSAGE = REFUSAL_DUTCH_TEXT.archived;
export const TRIP_HAS_BOOKINGS_CODE = 'TRIP_HAS_BOOKINGS';
/** Card #562: a trip that would be archived on creation is refused. */
export const TRIP_END_DATE_IN_PAST_MESSAGE = REFUSAL_DUTCH_TEXT.endDateInPast;
/** Card #604: the chosen guide is not a guide of the trip's organisation. */
export const TRIP_GUIDE_NOT_FOUND_MESSAGE = REFUSAL_DUTCH_TEXT.guideNotFound;

/** Card #766: a Hajj trip needs the organisation's Hajj module. */
export const TRIP_HAJJ_MODULE_DISABLED_MESSAGE = REFUSAL_DUTCH_TEXT.hajjModuleDisabled;

/** Card #662: another trip of the organisation already uses this name (slug). */
export const TRIP_NAME_ALREADY_EXISTS_MESSAGE = REFUSAL_DUTCH_TEXT.nameExists;
/** Card #662: what the organiser sees when creating a trip fails unexpectedly. */
export const TRIP_CREATE_FAILED_MESSAGE = REFUSAL_DUTCH_TEXT.createFailed;

export interface TripRefusal {
  code: string;
  error: string;
}

/** Dutch unless a translator (namespace trips.refusals) is given. */
export function tripHasBookingsMessage(
  bookingCount: number,
  translate: Translate = refusalText,
): string {
  return translate('hasBookings', { count: bookingCount });
}

export const TRIP_ARCHIVED_REFUSAL: TripRefusal = {
  code: TRIP_ARCHIVED_CODE,
  error: TRIP_ARCHIVED_MESSAGE,
};

export function tripHasBookingsRefusal(
  bookingCount: number,
  translate: Translate = refusalText,
): TripRefusal {
  return { code: TRIP_HAS_BOOKINGS_CODE, error: tripHasBookingsMessage(bookingCount, translate) };
}

/** Thrown by trip writes on an archived trip; `message` is the Dutch copy. */
export class TripArchivedError extends Error {
  readonly code = TRIP_ARCHIVED_CODE;

  constructor() {
    super(TRIP_ARCHIVED_MESSAGE);
    this.name = 'TripArchivedError';
  }
}

/** Chaos UC-041/042: a save built on a stale copy of a row is refused (compare-and-set on `updated_at`). */
export const EDIT_CONFLICT_CODE = 'EDIT_CONFLICT';
export const EDIT_CONFLICT_MESSAGE = REFUSAL_DUTCH_TEXT.editConflict;

/** Thrown when another organiser changed the row after this form loaded it. */
export class EditConflictError extends Error {
  readonly code = EDIT_CONFLICT_CODE;

  constructor() {
    super(EDIT_CONFLICT_MESSAGE);
    this.name = 'EditConflictError';
  }
}

export const TRIP_PILGRIM_BOOKED_CODE = 'TRIP_PILGRIM_BOOKED';

/** Card #636: a booked pilgrim only leaves a trip through a booking change. */
export function tripPilgrimBookedMessage(
  bookingNumber?: string | null,
  translate: Translate = refusalText,
): string {
  return bookingNumber
    ? translate('pilgrimBooked', { bookingNumber })
    : translate('pilgrimBookedNoNumber');
}

/** Thrown when a pilgrim that belongs to a booking is removed from a trip directly. */
export class TripPilgrimBookedError extends Error {
  readonly code = TRIP_PILGRIM_BOOKED_CODE;

  constructor(readonly bookingNumber?: string | null) {
    super(tripPilgrimBookedMessage(bookingNumber));
    this.name = 'TripPilgrimBookedError';
  }
}

export const TRIP_PILGRIM_HAJJ_CODE = 'HAJJ_PILGRIM_REMOVE_VIA_RPC';

/** Card #773: thrown when a traveller of a converted hajj registration is removed directly. */
export class TripPilgrimHajjError extends Error {
  readonly code = TRIP_PILGRIM_HAJJ_CODE;

  constructor() {
    super(REFUSAL_DUTCH_TEXT.pilgrimHajj);
    this.name = 'TripPilgrimHajjError';
  }
}

/** The message of a refusal raised in the browser, in the language of `translate` (namespace trips.refusals). */
export function tripRefusalErrorText(
  error: TripArchivedError | TripPilgrimBookedError | TripPilgrimHajjError,
  translate: Translate,
): string {
  return error instanceof TripPilgrimBookedError
    ? tripPilgrimBookedMessage(error.bookingNumber, translate)
    : localizeRefusalText(error.message, translate);
}

/**
 * The text of a trip-limit refusal: Dutch unless a translator (namespace
 * trips.list) is given. `maxActieveReizen` 0 means no active subscription.
 */
export function tripLimitMessage(
  maxActieveReizen: number,
  translate: Translate = dutchText('trips.list'),
): string {
  return maxActieveReizen > 0
    ? translate('limitReached', { maxTrips: maxActieveReizen })
    : translate('noSubscription');
}
