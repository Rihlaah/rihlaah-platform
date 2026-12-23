import type { Gender, UnassignedReason, UnassignedReasonCode } from './types';

/**
 * Dutch sentence (with the organizer's next step) per unplaced reason code
 * (card #468, DECISIONS §B "Unplaced reasons"). The matcher returns only the
 * code and its parameters; this map is the single place for the copy.
 */

export const UNPLACED_FALLBACK_SENTENCE =
  'Niet automatisch geplaatst. Wijs handmatig een kamer toe.';

const GENDER_ROOM_LABEL: Record<Gender, string> = { male: 'mannen', female: 'vrouwen' };

function noRoomOfTypeSentence(roomType: string): string {
  const roomTypeLabel = roomType.trim().length > 0 ? roomType : 'kamer van dit type';
  return `Geen ${roomTypeLabel} meer beschikbaar. Voeg een kamer toe of kies een ander kamertype.`;
}

function noRoomForGenderSentence(gender: Gender): string {
  return `Geen kamer voor ${GENDER_ROOM_LABEL[gender]} beschikbaar.`;
}

function roomTypeNotInHotelSentence(roomType: string): string {
  return `Dit hotel heeft geen kamers van het type ${roomType}. Voeg zo’n kamer toe of wijs handmatig een kamer toe.`;
}

const SENTENCE_BY_CODE: Record<UnassignedReasonCode, (reason: UnassignedReason) => string> = {
  NO_ROOM_OF_TYPE: (reason) => noRoomOfTypeSentence(reason.room_type),
  CAPACITY_EXHAUSTED: (reason) => noRoomOfTypeSentence(reason.room_type),
  ROOM_TYPE_NOT_IN_HOTEL: (reason) => roomTypeNotInHotelSentence(reason.room_type),
  NO_ROOM_FOR_GENDER: (reason) => noRoomForGenderSentence(reason.gender),
  BOOKING_EXCLUSIVITY_CONFLICT: () =>
    'De reizigers van deze boeking passen niet samen in één kamer. Pas de kamerindeling handmatig aan.',
};

export function unplacedReasonSentence(reason: UnassignedReason): string {
  const buildSentence = SENTENCE_BY_CODE[reason.reason_code];
  return buildSentence ? buildSentence(reason) : UNPLACED_FALLBACK_SENTENCE;
}
