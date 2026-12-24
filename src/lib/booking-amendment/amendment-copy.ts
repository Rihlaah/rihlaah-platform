import { type AmendmentText, DUTCH_AMENDMENT_TEXT } from './amendment-text';

import type { AmendmentIssue } from '@/lib/services/booking/amendment/amendment-types';

/**
 * Card #646: texts for the preview's warnings/errors and the API refusal codes.
 * Card #703: the Dutch constants come from the nl catalog (`bookings.amend`);
 * the functions answer in the language of the `text` they get (Dutch by default).
 */

const dutch = DUTCH_AMENDMENT_TEXT.translate;

export const TRIP_LOCKED_TEXT = dutch('messages.tripLocked');
export const BOOKING_CANCELLED_TEXT = dutch('messages.bookingCancelled');
export const AMENDMENT_IN_PROGRESS_TEXT = dutch('messages.inProgress');
export const VERSION_CONFLICT_TEXT = dutch('messages.versionConflict');
export const PRICE_CHANGED_TEXT = dutch('messages.priceChanged');
export const GENERIC_AMENDMENT_ERROR = dutch('messages.generic');

/** API refusal codes the wizard words itself; other codes show the server's `error`. */
const REFUSAL_KEYS: Record<string, string> = {
  TRIP_DEPARTED: 'tripLocked',
  TRIP_ARCHIVED: 'tripLocked',
  BOOKING_CANCELLED: 'bookingCancelled',
  AMENDMENT_IN_PROGRESS: 'inProgress',
  VERSION_MISMATCH: 'versionConflict',
  BOOKING_VERSION_CONFLICT: 'versionConflict',
  PRICE_CHANGED: 'priceChanged',
  ONLINE_EXCEEDS_REFUNDABLE: 'onlineExceedsRefundable',
  HOTEL_UPGRADE_WHOLE_BOOKING: 'upgradeWholeBooking',
};

export function refusalText(
  code: string | null,
  serverText: string | null,
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string {
  const key = code ? REFUSAL_KEYS[code] : undefined;
  if (key) {
    return text.translate(`messages.${key}`);
  }
  return serverText || text.translate('messages.generic');
}

/**
 * Sentences the amendment routes answer in Dutch (AMENDMENT_REFUSALS and the
 * wizard's own texts), in the language of `text`; anything else passes through.
 */
const SERVER_SENTENCE_KEYS = [
  'tripLocked',
  'tripLockedServer',
  'bookingCancelled',
  'bookingCancelledServer',
  'bookingNotFound',
  'tripOtherOrganization',
  'targetTripDeparted',
  'targetTripArchived',
  'versionMismatchServer',
  'inProgress',
  'versionConflict',
  'priceChanged',
  'generic',
  'onlineExceedsRefundable',
];

const SERVER_SENTENCES = new Map(
  SERVER_SENTENCE_KEYS.map((key) => [dutch(`messages.${key}`), key]),
);

export function localizeAmendmentMessage(message: string, text: AmendmentText): string {
  const key = SERVER_SENTENCES.get(message);
  return key ? text.translate(`messages.${key}`) : message;
}

function personsOf(issue: AmendmentIssue): string {
  return (issue.persons ?? []).join(', ');
}

function extrasOf(issue: AmendmentIssue): string {
  return (issue.extras ?? [])
    .map((extra) => (typeof extra === 'string' ? extra : `${extra.quantity}× ${extra.name}`))
    .join(', ');
}

type IssueText = (issue: AmendmentIssue, translate: AmendmentText['translate']) => string;

const WARNING_TEXTS: Record<string, IssueText> = {
  ROOM_ASSIGNMENT_LOST: (issue, translate) =>
    translate('warnings.roomAssignmentLost', {
      persons: personsOf(issue),
      count: issue.persons?.length ?? 0,
    }),
  EXTRAS_OF_REMOVED_PERSON: (issue, translate) =>
    translate('warnings.extrasOfRemovedPerson', {
      person: issue.person ?? '',
      extras: extrasOf(issue),
    }),
  EXTRAS_EXCEED_PERSONS: (_issue, translate) => translate('warnings.extrasExceedPersons'),
  DISCOUNT_REMOVED_PAY_MORE: (_issue, translate) => translate('warnings.discountRemovedPayMore'),
  EXTRAS_NOT_IN_NEW_TRIP: (issue, translate) =>
    translate('warnings.extrasNotInNewTrip', { extras: extrasOf(issue) }),
  DISCOUNT_REMOVED_NEW_TRIP: (_issue, translate) => translate('warnings.discountRemovedNewTrip'),
  HOTEL_UPGRADE_ROOM_RELEASED: (issue, translate) =>
    translate('warnings.roomReleased', { person: issue.person ?? '', city: issue.city ?? '' }),
};

const ERROR_TEXTS: Record<string, IssueText> = {
  ROOM_TYPE_REQUIRED: (issue, translate) =>
    translate('errors.roomTypeRequired', { persons: personsOf(issue) }),
  ROOM_TYPE_NOT_IN_TRIP: (issue, translate) =>
    translate('errors.roomTypeNotInTrip', { persons: personsOf(issue) }),
  ROOM_PLACES_MISMATCH: (issue, translate) =>
    issue.persons?.length
      ? translate('errors.roomPlacesMismatchFor', { persons: personsOf(issue) })
      : translate('errors.roomPlacesMismatch'),
  MAIN_BOOKER_REQUIRED: (_issue, translate) => translate('errors.mainBookerRequired'),
  MAIN_BOOKER_EMAIL_REQUIRED: (_issue, translate) => translate('errors.mainBookerEmailRequired'),
  NO_CHANGES: (_issue, translate) => translate('errors.noChanges'),
  DISCOUNT_INVALID: (_issue, translate) => translate('errors.discountInvalid'),
  DISCOUNT_EXPIRED: (_issue, translate) => translate('errors.discountExpired'),
  DISCOUNT_EXHAUSTED: (_issue, translate) => translate('errors.discountExhausted'),
  PERSON_NOT_IN_BOOKING: (_issue, translate) => translate('errors.personNotInBooking'),
  DUPLICATE_PERSON_CHANGE: (_issue, translate) => translate('errors.duplicatePersonChange'),
  PERSON_TYPE_UNKNOWN: (issue, translate) =>
    translate('errors.personTypeUnknown', { persons: personsOf(issue) }),
  EXTRA_NOT_AVAILABLE: (issue, translate) =>
    translate('errors.extraNotAvailable', { extras: extrasOf(issue) }),
  EXTRA_MAX_PER_PERSON: (issue, translate) =>
    translate('errors.extraMaxPerPerson', { extras: extrasOf(issue) }),
  HOTEL_UPGRADE_NEEDS_BED: (issue, translate) =>
    translate('errors.upgradeNeedsBed', { persons: personsOf(issue) }),
  EXTRA_QUANTITY_EXCEEDED: (issue, translate) =>
    translate('errors.extraQuantityExceeded', { extras: extrasOf(issue) }),
  HOTEL_UPGRADE_WHOLE_BOOKING: (_issue, translate) => translate('messages.upgradeWholeBooking'),
};

export function warningText(
  issue: AmendmentIssue,
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string {
  const build = WARNING_TEXTS[issue.code];
  return build
    ? build(issue, text.translate)
    : text.translate('warnings.fallback', { code: issue.code });
}

export function errorText(
  issue: AmendmentIssue,
  text: AmendmentText = DUTCH_AMENDMENT_TEXT,
): string {
  const build = ERROR_TEXTS[issue.code];
  return build
    ? build(issue, text.translate)
    : text.translate('errors.fallback', { code: issue.code });
}

export const DISCOUNT_ERROR_CODES = ['DISCOUNT_INVALID', 'DISCOUNT_EXPIRED', 'DISCOUNT_EXHAUSTED'];

/** The Dutch label (kept for callers outside the wizard). */
export const PRICE_SOURCE_LABELS: Record<string, string> = {
  booking: dutch('priceSource.booking'),
  current: dutch('priceSource.current'),
};

export function priceSourceLabel(source: string, text: AmendmentText): string {
  return source in PRICE_SOURCE_LABELS ? text.translate(`priceSource.${source}`) : '';
}
