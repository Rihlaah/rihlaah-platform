import { beforeEach, describe, expect, it, vi } from 'vitest';

import { setBookingRoomChoices } from '@/lib/actions/booking';
import { translatorFor } from '@/lib/i18n/server/translator';

import type * as TranslatorModule from '@/lib/i18n/server/translator';

// Card #865: the organizer saves room choices with their own session, so the
// database decides what they may change.

const { rpc, language } = vi.hoisted(() => ({
  rpc: vi.fn(),
  language: { current: 'nl' as 'nl' | 'en' | 'ar' },
}));

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc }) }));
vi.mock('@/lib/i18n/server/translator', async (importOriginal) => {
  const original = await importOriginal<typeof TranslatorModule>();
  return {
    ...original,
    getRequestTranslator: (namespace?: string) =>
      original.translatorFor(language.current, namespace),
  };
});

const BOOKING_ID = '33333333-3333-4333-8333-333333333333';
const PERSON_ID = '44444444-4444-4444-8444-444444444444';
const OTHER_ID = '55555555-5555-4555-8555-555555555555';
const CHOICES = [
  { booking_pilgrim_id: PERSON_ID, room_number: 2 },
  { booking_pilgrim_id: OTHER_ID, room_number: null },
];

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  language.current = 'nl';
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('setBookingRoomChoices', () => {
  it('sends the changed persons to the RPC of the session', async () => {
    expect(await setBookingRoomChoices(BOOKING_ID, CHOICES)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('rpc_set_booking_room_choices', {
      p_booking_id: BOOKING_ID,
      p_choices: CHOICES,
    });
  });

  it.each([
    [
      'TRIP_ARCHIVED',
      'Deze reis is gearchiveerd. De kamerverdeling kan niet meer worden gewijzigd.',
    ],
    ['FORBIDDEN', 'Je hebt geen toegang om deze kamerverdeling te wijzigen.'],
    ['ROOM_CHOICE_FULL', 'Deze kamer is al vol. Kies een andere kamer.'],
    ['ROOM_CHOICE_INVALID', 'Deze kamerkeuze klopt niet meer. Kies opnieuw een kamer.'],
  ])('answers %s in Dutch without the database text', async (code, sentence) => {
    rpc.mockResolvedValue({ error: { message: `${code}: internal detail` } });

    expect(await setBookingRoomChoices(BOOKING_ID, CHOICES)).toEqual({
      ok: false,
      code,
      error: sentence,
    });
  });

  it.each(['en', 'ar'] as const)('answers in the language of the request (%s)', async (locale) => {
    language.current = locale;
    rpc.mockResolvedValue({ error: { message: 'ROOM_CHOICE_FULL' } });
    const translate = await translatorFor(locale, 'bookings.detail.rooms.errors');

    expect(await setBookingRoomChoices(BOOKING_ID, CHOICES)).toMatchObject({
      error: translate('ROOM_CHOICE_FULL'),
    });
  });

  it('answers a general sentence for anything else and logs it', async () => {
    rpc.mockResolvedValue({ error: { message: 'internal detail', code: 'XX000' } });

    const result = await setBookingRoomChoices(BOOKING_ID, CHOICES);

    expect(result).toEqual({
      ok: false,
      code: 'INTERNAL',
      error: 'Opslaan van de kamerverdeling is mislukt. Probeer het opnieuw.',
    });
    expect(console.error).toHaveBeenCalled();
  });

  it.each([
    ['a booking id that is no id', 'x', CHOICES],
    ['no choices', BOOKING_ID, []],
    ['a room number below 1', BOOKING_ID, [{ booking_pilgrim_id: PERSON_ID, room_number: 0 }]],
    ['a person without an id', BOOKING_ID, [{ booking_pilgrim_id: 'x', room_number: 1 }]],
  ])('refuses %s without calling the database', async (_name, bookingId, choices) => {
    expect(await setBookingRoomChoices(bookingId, choices)).toMatchObject({
      ok: false,
      code: 'ROOM_CHOICE_INVALID',
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});
