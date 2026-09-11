import { describe, expect, it } from 'vitest';

import { resolveRoomTypeDescriptions } from '@/lib/services/booking/room-type-description-resolver';

/**
 * Trello #215: the public booking page showed the organization's default
 * room template ("Luxe en comfort" / "Afstand tot al-haram <400m" /
 * "Incl. ontbijt") for every trip, because it only read the JSON config
 * chain and never the description columns the organizer edits per room
 * row under Reizen -> {trip} -> Kamertypes.
 */
const templateConfig = {
  name: '2-persoons',
  description_1: 'Luxe en comfort',
  description_2: 'Afstand tot al-haram <400m',
  description_3: 'Incl. ontbijt',
};

describe('resolveRoomTypeDescriptions', () => {
  it('prefers the text configured on the room row over the config chain', () => {
    const rooms = [
      {
        description_1: 'Medina: 100m | Mekka: 200m',
        description_2: 'Ruime kamer',
        description_3: 'Incl. ontbijt, diner optioneel',
      },
    ];

    expect(resolveRoomTypeDescriptions(rooms, templateConfig)).toEqual({
      description_1: 'Medina: 100m | Mekka: 200m',
      description_2: 'Ruime kamer',
      description_3: 'Incl. ontbijt, diner optioneel',
    });
  });

  it('falls back to the config per line when the row leaves that line blank', () => {
    const rooms = [{ description_1: 'Eigen tekst', description_2: '   ', description_3: null }];

    expect(resolveRoomTypeDescriptions(rooms, templateConfig)).toEqual({
      description_1: 'Eigen tekst',
      description_2: 'Afstand tot al-haram <400m',
      description_3: 'Incl. ontbijt',
    });
  });

  it('takes the first non-blank line across the grouped room rows', () => {
    const rooms = [
      { description_1: null, description_2: '', description_3: 'Hotel B: halfpension' },
      { description_1: 'Hotel A: 5 sterren', description_2: 'Hotel A: 50m', description_3: null },
    ];

    expect(resolveRoomTypeDescriptions(rooms, undefined)).toEqual({
      description_1: 'Hotel A: 5 sterren',
      description_2: 'Hotel A: 50m',
      description_3: 'Hotel B: halfpension',
    });
  });

  it('prefers a config text_field over its description twin', () => {
    const config = { ...templateConfig, text_field_2: 'Override regel 2' };

    expect(resolveRoomTypeDescriptions([{}], config).description_2).toBe('Override regel 2');
  });

  it('returns nulls when neither the rows nor the config provide a line', () => {
    expect(resolveRoomTypeDescriptions([{ description_1: '' }], undefined)).toEqual({
      description_1: null,
      description_2: null,
      description_3: null,
    });
    expect(resolveRoomTypeDescriptions([], { text_field_1: ' ' })).toEqual({
      description_1: null,
      description_2: null,
      description_3: null,
    });
  });
});
