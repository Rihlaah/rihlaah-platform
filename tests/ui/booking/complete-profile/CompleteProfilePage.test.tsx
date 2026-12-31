import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { privateLinkCookieName, privateLinkHandle } from '@/lib/private-link/link-cookie';
import { COMPLETE_PROFILE_LINK } from '@/lib/private-link/private-link-pages';

import type { ReactElement } from 'react';

import { reloadRoomOfferAction } from '@/app/booking/complete-profile/room-offer-action';

// Card #647: the page resolves the persons of the link through
// rpc_booking_completion_view; a partial link shows only those persons.

const cookieJar = vi.hoisted(() => new Map<string, string>());

// The error pages are written by the server translator.
vi.mock('next-intl/server', async () => {
  const { translatorFor } = await import('@/lib/i18n/server/translator');
  return { getTranslations: (namespace?: string) => translatorFor('nl', namespace) };
});
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined),
  }),
}));

const TOKEN = '3b9f1c52-7d24-4e8a-9c61-5a0e2d7f8b13';
const OTHER_TOKEN = '6f1c2a34-5b6d-4e7f-8a9b-0c1d2e3f4a5b';

const rpc = vi.fn();
const formProps = vi.fn();
const fetchExtras = vi.fn();
const inventory = vi.fn();

const ROOMS = [
  { room_type: 'Dubbel', room_number: 1, places: 2, display_number: 1 },
  { room_type: 'Dubbel', room_number: 2, places: 2, display_number: 2 },
];

const PILGRIMS = [
  {
    id: 'bp-main',
    pilgrim_id: 'pl-1',
    type: 'main',
    first_name: 'Amina',
    last_name: 'B',
    passport_number: '',
    preferred_roomtype: 'Dubbel',
    person_type_label: 'Volwassenen',
  },
  {
    id: 'bp-old',
    pilgrim_id: 'pl-2',
    type: 'dependent',
    first_name: 'Yassin',
    last_name: 'B',
    passport_number: 'X1',
    preferred_roomtype: 'Dubbel',
    person_type_label: 'Volwassenen',
  },
  {
    id: 'bp-new',
    pilgrim_id: 'pl-3',
    type: 'dependent',
    first_name: 'Ilyas',
    last_name: 'B',
    passport_number: null,
    preferred_roomtype: 'Dubbel',
    person_type_label: 'Volwassenen',
  },
];

const TOKEN_ROW = {
  id: 'ct-1',
  booking_id: 'booking-1',
  expires_at: '2999-01-01T00:00:00Z',
  used_at: null,
  bookings: {
    id: 'booking-1',
    booking_number: 'B-1',
    organization_id: 'org-1',
    version: 4,
    room_selection: [{ room_type_label: 'Dubbel', quantity: 3 }],
    person_types_snapshot: [],
    trip: { id: 't1', trip_name: 'Umrah' },
    booking_pilgrims: PILGRIMS.map((pilgrim) => ({ ...pilgrim })),
  },
};

const HOTELS = [
  { id: 'voco', hotel_name: 'VOCO', city: 'Mekka', upgrade_of_id: null },
  { id: 'address', hotel_name: 'The Address', city: 'Mekka', upgrade_of_id: 'voco' },
];

function chain(result: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'in']) {
    builder[method] = () => builder;
  }
  builder.single = async () => result;
  builder.maybeSingle = async () => result;
  builder.then = (resolve: (value: unknown) => void) => resolve(result);
  return builder;
}

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    rpc: (name: string, args: unknown) =>
      name === 'booking_room_inventory' ? inventory(args) : rpc(name, args),
    from: (table: string) => {
      if (table === 'booking_completion_tokens') {
        return chain({ data: structuredClone(TOKEN_ROW), error: null });
      }
      if (table === 'organizations') {
        return chain({ data: { id: 'org-1', company_name: 'Reizen' }, error: null });
      }
      if (table === 'trip_accommodations') {
        return chain({ data: HOTELS, error: null });
      }
      return chain({ data: table === 'pilgrims' ? [] : null, error: null });
    },
  }),
}));
vi.mock('@/lib/services/booking/booking-extras-service', () => ({
  fetchBookingExtrasAssignment: (input: unknown) => fetchExtras(input),
}));
vi.mock('@/lib/repositories/person-type-settings-repository', () => ({
  fetchPersonTypesForTrip: vi.fn(async () => []),
}));
vi.mock('@/components/public/PublicPageLayout', () => ({
  default: ({ children }: { children: unknown }) => children,
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/app/booking/complete-profile/CompleteProfileForm', () => ({
  default: (props: unknown) => {
    formProps(props);
    return null;
  },
}));

async function renderPage(token = TOKEN): Promise<void> {
  const { default: Page } = await import('@/app/booking/complete-profile/CompleteProfilePage');
  const link = privateLinkHandle(token);
  const element = (await Page({ searchParams: Promise.resolve({ link }) })) as ReactElement;
  render(element);
}

function lastFormProps() {
  return formProps.mock.calls.at(-1)?.[0] as {
    booking: {
      booking_pilgrims: Array<{ id: string; preferred_roomtype: string | null }>;
      room_selection: Array<{ quantity: number }>;
      version: number;
      main_booker_context: { id: string } | null;
    };
    token: string;
    isPartial: boolean;
    extras: Array<{ extra_code: string; booked_quantity: number }>;
    roomOffer: { typePlaces: Record<string, number> };
    reloadRoomOffer: unknown;
  };
}

const EXTRAS = [
  {
    extra_code: 'diner',
    extra_name: 'Diner',
    booked_quantity: 3,
    assigned_quantity: 2,
    assignments: [
      { booking_pilgrim_id: 'bp-main', quantity: 1 },
      { booking_pilgrim_id: 'bp-old', quantity: 1 },
    ],
  },
];

describe('CompleteProfilePage', () => {
  beforeEach(() => {
    rpc.mockReset();
    formProps.mockReset();
    fetchExtras.mockReset();
    fetchExtras.mockResolvedValue(EXTRAS);
    inventory.mockReset();
    inventory.mockResolvedValue({ data: ROOMS, error: null });
    cookieJar.clear();
    for (const token of [TOKEN, OTHER_TOKEN]) {
      cookieJar.set(privateLinkCookieName(COMPLETE_PROFILE_LINK, privateLinkHandle(token)), token);
    }
  });

  it('gives the form the token of its own link, with two links in one browser', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no view' } });

    await renderPage(TOKEN);
    expect(lastFormProps().token).toBe(TOKEN);

    await renderPage(OTHER_TOKEN);
    expect(lastFormProps().token).toBe(OTHER_TOKEN);
  });

  it('partial token: passes only its persons, scoped rooms and extras, and skips the soft reset', async () => {
    rpc.mockResolvedValue({
      data: { booking_id: 'booking-1', is_partial: true, booking_pilgrim_ids: ['bp-new'] },
      error: null,
    });

    await renderPage();

    const props = lastFormProps();
    expect(props.isPartial).toBe(true);
    expect(props.booking.booking_pilgrims.map((pilgrim) => pilgrim.id)).toEqual(['bp-new']);
    // main booker has no passport number: a full token would null the room, a partial one must not
    expect(props.booking.booking_pilgrims[0].preferred_roomtype).toBe('Dubbel');
    expect(props.booking.room_selection).toEqual([expect.objectContaining({ quantity: 1 })]);
    expect(props.booking.main_booker_context?.id).toBe('bp-main');
    expect(props.booking.version).toBe(4);
    expect(props.extras).toEqual([
      expect.objectContaining({ extra_code: 'diner', booked_quantity: 1, assignments: [] }),
    ]);
  });

  it('full token: unchanged, all persons, soft reset still applies', async () => {
    rpc.mockResolvedValue({
      data: {
        booking_id: 'booking-1',
        is_partial: false,
        booking_pilgrim_ids: ['bp-main', 'bp-old', 'bp-new'],
      },
      error: null,
    });

    await renderPage();

    const props = lastFormProps();
    expect(props.isPartial).toBe(false);
    expect(props.booking.booking_pilgrims).toHaveLength(3);
    expect(
      props.booking.booking_pilgrims.every((pilgrim) => pilgrim.preferred_roomtype === null),
    ).toBe(true);
    expect(props.extras[0].booked_quantity).toBe(3);
  });

  it('falls back to all persons when the backend has no rpc_booking_completion_view yet', async () => {
    rpc.mockResolvedValue({
      data: null,
      error: {
        code: 'PGRST202',
        message: 'Could not find the function public.rpc_booking_completion_view',
      },
    });

    await renderPage();

    const props = lastFormProps();
    expect(props.isPartial).toBe(false);
    expect(props.booking.booking_pilgrims).toHaveLength(3);
  });

  it('gives the form the upgrade hotels of the trip for a booked upgrade (card #802)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no view' } });
    const booking = TOKEN_ROW.bookings as Record<string, unknown>;
    booking.extras_selection = [{ extra_code: 'up', category: 'hotel_upgrade' }];
    fetchExtras.mockResolvedValue([{ ...EXTRAS[0], extra_code: 'up', assignments: [] }]);

    await renderPage();
    delete booking.extras_selection;

    expect(lastFormProps()).toHaveProperty('upgradeStays', [
      {
        upgradeHotelId: 'address',
        upgradeHotelName: 'The Address',
        standardHotelName: 'VOCO',
        city: 'Mekka',
      },
    ]);
  });

  it('gives the form no upgrade hotels without a booked upgrade', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no view' } });

    await renderPage();

    expect(lastFormProps()).toHaveProperty('upgradeStays', []);
  });

  it('gives the form every booked room of the booking (card #865)', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no view' } });

    await renderPage();

    expect(inventory).toHaveBeenCalledWith({ p_booking_id: 'booking-1' });
    expect(lastFormProps().roomOffer).toEqual({
      rooms: ROOMS,
      typePlaces: { Dubbel: 3 },
      takenElsewhere: [],
    });
    expect(lastFormProps().reloadRoomOffer).toBe(reloadRoomOfferAction);
  });

  it('partial token: counts the persons outside the link against the rooms (card #865)', async () => {
    rpc.mockResolvedValue({
      data: { booking_id: 'booking-1', is_partial: true, booking_pilgrim_ids: ['bp-new'] },
      error: null,
    });

    await renderPage();

    expect(lastFormProps().roomOffer.typePlaces).toEqual({ Dubbel: 1 });
  });

  it('shows the load error instead of room types when the rooms cannot be read', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'no view' } });
    inventory.mockResolvedValue({ data: null, error: { message: 'internal detail' } });

    await renderPage();

    expect(formProps).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain('internal detail');
    expect(document.querySelector('h1')?.textContent).toBe(
      (await translatorFor('nl'))('public.completeProfile.page.loadError.title'),
    );
  });
});
