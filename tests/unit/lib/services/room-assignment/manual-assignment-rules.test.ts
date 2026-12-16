import { describe, expect, it } from 'vitest';

import {
  evaluateManualAssignment,
  refusalFromRpcMessage,
} from '@/lib/services/room-assignment/manual-assignment-rules';

import type { ManualAssignmentContext } from '@/lib/services/room-assignment/manual-assignment-rules';

const RUNNING_TRIP = { status: 'planned', end_date: '2099-12-31' };

function context(overrides: Partial<ManualAssignmentContext>): ManualAssignmentContext {
  return {
    trip: RUNNING_TRIP,
    roomGenderType: null,
    roomPlaces: 2,
    bedUsersInRoom: 0,
    pilgrimGender: 'female',
    pilgrimNeedsBed: true,
    ...overrides,
  };
}

describe('evaluateManualAssignment', () => {
  it('allows a free, unlocked room', () => {
    expect(evaluateManualAssignment(context({}))).toBeNull();
  });

  it('refuses a woman in a men-locked room', () => {
    expect(evaluateManualAssignment(context({ roomGenderType: 'Male' }))).toEqual({
      code: 'ROOM_GENDER_LOCKED',
      error: 'Deze kamer is voor mannen.',
    });
  });

  it('refuses a man in a women-locked room', () => {
    const refusal = evaluateManualAssignment(
      context({ roomGenderType: 'Female', pilgrimGender: 'male' }),
    );
    expect(refusal?.error).toBe('Deze kamer is voor vrouwen.');
  });

  it('does not lock a mixed room', () => {
    expect(evaluateManualAssignment(context({ roomGenderType: 'Mixed' }))).toBeNull();
  });

  it('refuses a full room', () => {
    expect(evaluateManualAssignment(context({ bedUsersInRoom: 2 }))).toEqual({
      code: 'ROOM_FULL',
      error: 'Deze kamer is vol.',
    });
  });

  it('still lets a bedless pilgrim (baby) join a full or locked room', () => {
    const baby = context({ bedUsersInRoom: 2, roomGenderType: 'Male', pilgrimNeedsBed: false });
    expect(evaluateManualAssignment(baby)).toBeNull();
  });

  it('refuses every change on a trip past its end date', () => {
    const refusal = evaluateManualAssignment(
      context({ trip: { status: 'planned', end_date: '2000-01-01' }, pilgrimNeedsBed: false }),
    );
    expect(refusal).toEqual({
      code: 'TRIP_ARCHIVED',
      error: 'Deze reis is gearchiveerd en kan niet meer worden gewijzigd.',
    });
  });

  it('refuses every change on a trip with status archived', () => {
    const refusal = evaluateManualAssignment(
      context({ trip: { status: 'archived', end_date: '2099-01-01' } }),
    );
    expect(refusal?.code).toBe('TRIP_ARCHIVED');
  });
});

describe('refusalFromRpcMessage', () => {
  it('maps the RPC RAISE messages to Dutch refusals', () => {
    expect(refusalFromRpcMessage('ROOM_FULL')?.error).toBe('Deze kamer is vol.');
    expect(refusalFromRpcMessage('ROOM_GENDER_LOCKED:women')?.error).toBe(
      'Deze kamer is voor vrouwen.',
    );
    expect(refusalFromRpcMessage('TRIP_ARCHIVED')?.code).toBe('TRIP_ARCHIVED');
    expect(refusalFromRpcMessage('FORBIDDEN')).toEqual({
      code: 'FORBIDDEN',
      error: 'Geen toegang.',
    });
  });

  it.each([
    ['GUIDE_NOT_ON_TRIP', 'Deze begeleider hoort niet bij deze reis.'],
    ['GUIDE_ALREADY_IN_ROOM', 'Deze begeleider staat al in een kamer van dit hotel.'],
    [
      'GUIDE_GENDER_UNKNOWN',
      'Het geslacht van deze begeleider is niet ingevuld. Vul dit in bij de begeleider of kies een kamer zonder geslacht.',
    ],
  ])('maps the guide refusal %s to its Dutch copy', (message, copy) => {
    expect(refusalFromRpcMessage(message)).toEqual({ code: message, error: copy });
  });

  it('keeps the pilgrim refusals for the guide path: a full or locked room', () => {
    expect(refusalFromRpcMessage('ROOM_FULL')?.code).toBe('ROOM_FULL');
    expect(refusalFromRpcMessage('ROOM_GENDER_LOCKED:men')?.error).toBe(
      'Deze kamer is voor mannen.',
    );
  });

  it('returns null for unknown or missing messages', () => {
    expect(refusalFromRpcMessage('duplicate key value')).toBeNull();
    expect(refusalFromRpcMessage(undefined)).toBeNull();
  });
});
