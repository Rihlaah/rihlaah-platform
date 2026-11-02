import { describe, expect, it } from 'vitest';

import {
  UNPLACED_FALLBACK_SENTENCE,
  unplacedReasonSentence,
} from '@/lib/services/room-assignment/unplaced-reasons';

import type { UnassignedReason } from '@/lib/services/room-assignment/types';

function reason(overrides: Partial<UnassignedReason>): UnassignedReason {
  return {
    pilgrim_id: 'p1',
    reason_code: 'NO_ROOM_OF_TYPE',
    room_type: '4-persoons',
    gender: 'female',
    ...overrides,
  };
}

describe('unplacedReasonSentence', () => {
  it('names the missing room type and the next step', () => {
    expect(unplacedReasonSentence(reason({ reason_code: 'NO_ROOM_OF_TYPE' }))).toBe(
      'Geen 4-persoons meer beschikbaar. Voeg een kamer toe of kies een ander kamertype.',
    );
  });

  it('uses the same sentence when every room of the type is full', () => {
    expect(unplacedReasonSentence(reason({ reason_code: 'CAPACITY_EXHAUSTED' }))).toBe(
      'Geen 4-persoons meer beschikbaar. Voeg een kamer toe of kies een ander kamertype.',
    );
  });

  it('names gender separation as the cause', () => {
    expect(
      unplacedReasonSentence(reason({ reason_code: 'NO_ROOM_FOR_GENDER', gender: 'female' })),
    ).toBe('Geen kamer voor vrouwen beschikbaar.');
    expect(
      unplacedReasonSentence(reason({ reason_code: 'NO_ROOM_FOR_GENDER', gender: 'male' })),
    ).toBe('Geen kamer voor mannen beschikbaar.');
  });

  it('explains a booking that does not fit in one room', () => {
    expect(unplacedReasonSentence(reason({ reason_code: 'BOOKING_EXCLUSIVITY_CONFLICT' }))).toBe(
      'De reizigers van deze boeking passen niet samen in één kamer. Pas de kamerindeling handmatig aan.',
    );
  });

  it('falls back for an unknown code', () => {
    const unknown = reason({ reason_code: 'SOMETHING_NEW' as UnassignedReason['reason_code'] });
    expect(unplacedReasonSentence(unknown)).toBe(UNPLACED_FALLBACK_SENTENCE);
  });

  it('never emits English matcher text', () => {
    const sentence = unplacedReasonSentence(reason({ room_type: '' }));
    expect(sentence).not.toMatch(/No room|exists/);
  });
});
