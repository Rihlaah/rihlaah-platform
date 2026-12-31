import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  linkBookingsAction,
  searchLinkableBookingsAction,
  setRoomUnlinkedAction,
  unlinkBookingAction,
} from '@/lib/actions/booking';
import { translatorFor } from '@/lib/i18n/server/translator';
import { OrgAccessError } from '@/lib/services/trip/trip-auth-guard';

import type * as TranslatorModule from '@/lib/i18n/server/translator';

// Card #867: linking bookings and unlinking rooms runs with the organizer's own
// session, so the database decides who may change what.

const { rpc, language, assertMember, bookingLookup } = vi.hoisted(() => ({
  rpc: vi.fn(),
  assertMember: vi.fn(),
  bookingLookup: vi.fn(),
  language: { current: 'nl' as 'nl' | 'en' | 'ar' },
}));

vi.mock('@/lib/supabase/server', () => ({ createSupabaseServerClient: async () => ({ rpc }) }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({
        eq: (_column: string, bookingId: string) => ({
          maybeSingle: () => bookingLookup(bookingId),
        }),
      }),
    }),
  }),
}));
vi.mock('@/lib/services/trip/trip-auth-guard', () => {
  class OrgAccessError extends Error {}
  return { OrgAccessError, assertOrgMembership: assertMember };
});
vi.mock('@/lib/i18n/server/translator', async (importOriginal) => {
  const original = await importOriginal<typeof TranslatorModule>();
  return {
    ...original,
    getRequestTranslator: (namespace?: string) =>
      original.translatorFor(language.current, namespace),
  };
});

const ORG = 'org-a';
const FORBIDDEN_STATUS = 403;
const refusedAccess = () => new OrgAccessError('refused', FORBIDDEN_STATUS);
const BOOKING_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_BOOKING_ID = '66666666-6666-4666-8666-666666666666';
const PERSON_ID = '44444444-4444-4444-8444-444444444444';
const SECOND_PERSON_ID = '55555555-5555-4555-8555-555555555555';
const FOUND = {
  booking_id: OTHER_BOOKING_ID,
  booking_number: 'BK-0002',
  main_booker_name: 'Fatima Jansen',
  group_id: null,
};

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: null, error: null });
  assertMember.mockReset().mockResolvedValue({});
  bookingLookup.mockReset().mockResolvedValue({ data: { organization_id: ORG }, error: null });
  language.current = 'nl';
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('the RPC calls of the organizer session', () => {
  it('links the two bookings', async () => {
    expect(await linkBookingsAction(BOOKING_ID, OTHER_BOOKING_ID)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('rpc_link_bookings', {
      p_booking_id: BOOKING_ID,
      p_other_booking_id: OTHER_BOOKING_ID,
    });
  });

  it('takes one booking out of its group', async () => {
    expect(await unlinkBookingAction(OTHER_BOOKING_ID)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('rpc_unlink_booking', { p_booking_id: OTHER_BOOKING_ID });
  });

  it.each([true, false])('sets the unlinked flag of the persons to %s', async (unlinked) => {
    const ids = [PERSON_ID, SECOND_PERSON_ID];

    expect(await setRoomUnlinkedAction(BOOKING_ID, ids, unlinked)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith('rpc_set_room_unlinked', {
      p_booking_id: BOOKING_ID,
      p_booking_pilgrim_ids: ids,
      p_unlinked: unlinked,
    });
  });

  it('searches the bookings that can be linked, without spaces around the query', async () => {
    rpc.mockResolvedValue({ data: [FOUND], error: null });

    expect(await searchLinkableBookingsAction(BOOKING_ID, '  jan ')).toEqual({
      ok: true,
      bookings: [FOUND],
    });
    expect(rpc).toHaveBeenCalledWith('rpc_search_linkable_bookings', {
      p_booking_id: BOOKING_ID,
      p_query: 'jan',
    });
  });

  it('answers no bookings when the database answers nothing', async () => {
    expect(await searchLinkableBookingsAction(BOOKING_ID, 'jan')).toEqual({
      ok: true,
      bookings: [],
    });
  });

  it('asks nothing for a query of one character', async () => {
    expect(await searchLinkableBookingsAction(BOOKING_ID, ' j ')).toEqual({
      ok: true,
      bookings: [],
    });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('invalid input', () => {
  it.each([
    ['link', () => linkBookingsAction(BOOKING_ID, 'other'), 'BOOKING_NOT_FOUND'],
    ['unlink', () => unlinkBookingAction(''), 'BOOKING_NOT_FOUND'],
    ['search', () => searchLinkableBookingsAction('booking', 'jan'), 'BOOKING_NOT_FOUND'],
    ['flag', () => setRoomUnlinkedAction(BOOKING_ID, [], true), 'PERSON_NOT_IN_BOOKING'],
    ['flag', () => setRoomUnlinkedAction(BOOKING_ID, ['p-1'], true), 'PERSON_NOT_IN_BOOKING'],
  ])('never reaches the database (%s)', async (_name, call, code) => {
    expect(await call()).toMatchObject({ ok: false, code });
    expect(rpc).not.toHaveBeenCalled();
  });
});

const REFUSALS = [
  ['FORBIDDEN', 'Je hebt geen toegang om deze koppeling te wijzigen.'],
  ['TRIP_ARCHIVED', 'Deze reis is gearchiveerd. Koppelingen kunnen niet meer worden gewijzigd.'],
  ['BOOKING_NOT_FOUND', 'Deze boeking is niet gevonden.'],
  ['LINK_SAME_BOOKING', 'Je kunt een boeking niet aan zichzelf koppelen.'],
  ['LINK_DIFFERENT_TRIP', 'Deze boeking hoort niet bij dezelfde reis.'],
  ['LINK_BOOKING_CANCELLED', 'Een geannuleerde boeking kan niet worden gekoppeld.'],
  ['PERSON_NOT_IN_BOOKING', 'Deze persoon hoort niet meer bij de boeking. Vernieuw de pagina.'],
] as const;

const CALLS = [
  ['link', () => linkBookingsAction(BOOKING_ID, OTHER_BOOKING_ID)],
  ['unlink', () => unlinkBookingAction(BOOKING_ID)],
  ['flag', () => setRoomUnlinkedAction(BOOKING_ID, [PERSON_ID], true)],
  ['search', () => searchLinkableBookingsAction(BOOKING_ID, 'jan')],
] as const;

describe('refusals', () => {
  it.each(REFUSALS)('answers %s in Dutch without the database text', async (code, sentence) => {
    rpc.mockResolvedValue({ data: null, error: { message: `${code}: internal detail` } });

    for (const [, call] of CALLS) {
      expect(await call()).toEqual({ ok: false, code, error: sentence });
    }
  });

  it.each(['en', 'ar'] as const)('answers in the language of the request (%s)', async (locale) => {
    language.current = locale;
    rpc.mockResolvedValue({ error: { message: 'LINK_DIFFERENT_TRIP' } });
    const translate = await translatorFor(locale, 'bookings.detail.roomLinks.errors');

    expect(await linkBookingsAction(BOOKING_ID, OTHER_BOOKING_ID)).toMatchObject({
      error: translate('LINK_DIFFERENT_TRIP'),
    });
  });

  it.each(CALLS)('answers a general sentence for anything else on %s', async (_name, call) => {
    rpc.mockResolvedValue({ data: null, error: { message: 'internal detail', code: 'XX000' } });

    const result = await call();

    expect(result).toEqual({
      ok: false,
      code: 'INTERNAL',
      error: 'Opslaan is mislukt. Probeer het opnieuw.',
    });
    expect(console.error).toHaveBeenCalled();
  });
});

describe('the organization guard of the platform', () => {
  it.each(CALLS)('asks for the organization of the booking on %s', async (_name, call) => {
    await call();

    expect(bookingLookup).toHaveBeenCalledWith(BOOKING_ID);
    expect(assertMember).toHaveBeenCalledWith(ORG);
  });

  it.each(CALLS)('refuses a caller without membership on %s', async (_name, call) => {
    assertMember.mockRejectedValue(refusedAccess());

    expect(await call()).toEqual({
      ok: false,
      code: 'FORBIDDEN',
      error: 'Je hebt geen toegang om deze koppeling te wijzigen.',
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(CALLS)('answers an unknown booking on %s', async (_name, call) => {
    bookingLookup.mockResolvedValue({ data: null, error: null });

    expect(await call()).toMatchObject({ ok: false, code: 'BOOKING_NOT_FOUND' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each(CALLS)('answers a general sentence when the lookup fails on %s', async (_name, call) => {
    bookingLookup.mockResolvedValue({ data: null, error: { message: 'internal detail' } });

    expect(await call()).toMatchObject({ ok: false, code: 'INTERNAL' });
    expect(rpc).not.toHaveBeenCalled();
  });
});
