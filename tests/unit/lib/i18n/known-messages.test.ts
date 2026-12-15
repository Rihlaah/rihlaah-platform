import { describe, expect, it } from 'vitest';

import { knownMessages } from '@/lib/i18n/known-messages';

import { translateRoomEditError } from '@/app/dashboard/organisator/reizen/[id]/kamerindeling/[accommodationId]/bewerken/room-edit-errors';

// Card #703: a Dutch message held in state is shown in the reader's language.

const messages = knownMessages('trips.rooms.errors', ['addGuide', 'removeGuide']);
const translate = (key: string) => `[${key}]`;
const translators = {
  errors: (key: string) => `[errors.${key}]`,
  refusals: (key: string) => `[refusals.${key}]`,
};

describe('knownMessages', () => {
  it('reads the Dutch text from the nl catalog', () => {
    expect(messages.dutch.addGuide).toBe('Fout bij het toevoegen van begeleider');
  });

  it('translates a known message and passes an unknown one through', () => {
    expect(messages.translate(messages.dutch.removeGuide, translate)).toBe('[removeGuide]');
    expect(messages.translate('duplicate key value', translate)).toBe('duplicate key value');
  });
});

describe('translateRoomEditError', () => {
  it('translates the errors of the room edit hooks', () => {
    expect(translateRoomEditError('Fout bij het toevoegen van begeleider', translators)).toBe(
      '[errors.addGuide]',
    );
  });

  it('translates a refusal raised in the browser', () => {
    expect(translateRoomEditError('Deze kamer is vol.', translators)).toBe('[refusals.roomFull]');
  });

  it('leaves any other text untouched', () => {
    expect(translateRoomEditError('Room is full', translators)).toBe('Room is full');
  });
});
