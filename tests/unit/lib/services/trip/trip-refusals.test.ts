import { describe, expect, it } from 'vitest';

import {
  refusalFromRpcMessage,
  ROOM_FULL_REFUSAL,
} from '@/lib/services/room-assignment/manual-assignment-rules';
import {
  localizeRefusal,
  localizeRefusalText,
  TRIP_ARCHIVED_MESSAGE,
  TRIP_ARCHIVED_REFUSAL,
  tripHasBookingsMessage,
  tripPilgrimBookedMessage,
} from '@/lib/services/trip/trip-refusals';

// Card #703: the Dutch refusal copy is read from the nl catalog (existing
// clients and tests compare with it) and answered in the language of the request.

const PLURAL_COUNT = 3;
const translate = (key: string, values?: Record<string, string | number>) =>
  `[${key}${values ? ` ${JSON.stringify(values)}` : ''}]`;

describe('Dutch refusal copy', () => {
  it('is unchanged', () => {
    expect(TRIP_ARCHIVED_MESSAGE).toBe(
      'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    );
    expect(ROOM_FULL_REFUSAL).toEqual({ code: 'ROOM_FULL', error: 'Deze kamer is vol.' });
    expect(refusalFromRpcMessage('ROOM_GENDER_LOCKED:women')?.error).toBe(
      'Deze kamer is voor vrouwen.',
    );
    expect(refusalFromRpcMessage('GUIDE_GENDER_UNKNOWN')?.error).toBe(
      'Het geslacht van deze begeleider is niet ingevuld. Vul dit in bij de begeleider of kies een kamer zonder geslacht.',
    );
  });

  it('keeps the singular and plural booking count', () => {
    expect(tripHasBookingsMessage(1)).toMatch(/^Deze reis heeft 1 boeking en kan daarom/);
    expect(tripHasBookingsMessage(PLURAL_COUNT)).toMatch(
      /^Deze reis heeft 3 boekingen en kan daarom/,
    );
  });

  it('names the booking of a booked pilgrim, or says a booking', () => {
    expect(tripPilgrimBookedMessage('RH-1')).toBe(
      'Deze pelgrim hoort bij boeking RH-1 — wijzig de boeking',
    );
    expect(tripPilgrimBookedMessage()).toBe(
      'Deze pelgrim hoort bij een boeking — wijzig de boeking',
    );
  });
});

describe('localizing a refusal', () => {
  it('translates the text and keeps the code', () => {
    expect(localizeRefusal(TRIP_ARCHIVED_REFUSAL, translate)).toEqual({
      code: 'TRIP_ARCHIVED',
      error: '[archived]',
    });
  });

  it('translates every guide and room refusal by its Dutch text', () => {
    for (const rpcMessage of [
      'ROOM_FULL',
      'ROOM_GENDER_LOCKED:men',
      'GUIDE_NOT_ON_TRIP',
      'GUIDE_ALREADY_IN_ROOM',
      'GUIDE_GENDER_UNKNOWN',
      'FORBIDDEN',
    ]) {
      const refusal = refusalFromRpcMessage(rpcMessage);
      expect(localizeRefusalText(refusal?.error ?? '', translate)).toMatch(/^\[\w+\]$/);
    }
  });

  it('leaves a raw technical message untouched', () => {
    expect(localizeRefusalText('duplicate key value', translate)).toBe('duplicate key value');
  });
});
