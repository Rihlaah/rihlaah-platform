import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toast } from 'sonner';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildRoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';
import type { RoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import type { BookedRoom, RoomChoice } from '@/lib/types/booked-room';

import CompleteProfileForm from '@/app/booking/complete-profile/CompleteProfileForm';

// Card #865: every person with a bed chooses one of the booked rooms.

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), custom: vi.fn(), success: vi.fn() },
}));

const DOUBLE = '2-persoons';
const SETTINGS: Settings = {
  primaryColor: '#000000',
  buttonColor: '#000000',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};
const ORGANIZATION = {
  id: 'org-1',
  company_name: 'Test Reizen',
  address: null,
  postal_code: null,
  city: null,
  phone: '0101234567',
  email: 'info@test-reizen.nl',
};

function room(displayNumber: number, type: string, number: number, places = 2): BookedRoom {
  return { display_number: displayNumber, room_type: type, room_number: number, places };
}

const TWO_DOUBLES = [room(1, DOUBLE, 1), room(2, DOUBLE, 2)];

function offerOf(rooms: BookedRoom[], places: number, outsiders: RoomChoice[] = []): RoomOffer {
  const roomSelection = [{ room_type_label: DOUBLE, quantity: places }];
  return buildRoomOffer({ rooms, roomSelection, outsiders });
}

function buildPilgrim(overrides: Partial<BookingPilgrim> & { id: string }): BookingPilgrim {
  return {
    first_name: 'Amina',
    last_name: 'Booker',
    email: 'amina@example.com',
    type: 'dependent',
    birthdate: '1990-01-01',
    gender: 'female',
    phone: '612345678',
    country_code: '+31',
    address: 'Teststraat 1',
    postal_code: '1234AB',
    city: 'Amsterdam',
    country: 'Nederland',
    person_type_label: 'Volwassenen',
    preferred_roomtype: null,
    preferred_room_number: null,
    emergency_contact_name: 'Karim',
    emergency_contact_mobile: '611111111',
    emergency_contact_relationship: 'Familie',
    passport_document_url: 'https://files/passport.pdf',
    passport_photo_url: 'https://files/photo.jpg',
    nationality: 'Marokkaanse',
    passport_number: 'AB123',
    passport_expiry_date: '2031-01-01',
    medical_conditions: null,
    wheelchair: false,
    spoken_languages: ['nl'],
    ...overrides,
  };
}

const MAIN = buildPilgrim({ id: 'main', type: 'main', email: 'main@example.com' });
const SECOND = buildPilgrim({ id: 'second', first_name: 'Youssef', last_name: 'Tahiri' });
const THIRD = buildPilgrim({ id: 'third', first_name: 'Khadija', last_name: 'Bennani' });
const BABY = buildPilgrim({
  id: 'baby',
  first_name: 'Nora',
  last_name: 'Baby',
  person_type_label: "Baby's",
});

const fetchMock = vi.fn();
let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  window.scrollTo = vi.fn();
  fetchMock.mockReset().mockImplementation(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
  }));
  vi.mocked(toast.error).mockReset();
  vi.mocked(toast.custom).mockReset();
});

afterEach(() => vi.unstubAllGlobals());

interface FormExtras {
  reload?: (token: string) => Promise<RoomOffer | null>;
  /** Partial link: the main booker, who is not one of the persons of the link. */
  mainBooker?: BookingPilgrim;
}

function renderForm(
  pilgrims: BookingPilgrim[],
  roomOffer: RoomOffer,
  { reload, mainBooker }: FormExtras = {},
) {
  return render(
    <CompleteProfileForm
      booking={{
        id: 'booking-1',
        booking_number: 'B-1',
        total_amount: 100,
        deposit_amount: null,
        payment_status: 'paid',
        booking_status: 'confirmed',
        organization_id: 'org-1',
        room_selection: null,
        trip: { id: 't', trip_name: 'Umrah', start_date: null, end_date: null },
        booking_pilgrims: pilgrims,
        main_booker_context: mainBooker ?? null,
        version: 3,
      }}
      token="tok"
      settings={SETTINGS}
      organization={ORGANIZATION}
      personTypes={DEFAULT_PERSON_TYPES}
      roomOffer={roomOffer}
      reloadRoomOffer={reload}
    />,
    { wrapper },
  );
}

function roomSelect(name: string): HTMLSelectElement {
  return screen.getByRole('combobox', { name: `${name}:` });
}

function optionsOf(name: string): string[] {
  return within(roomSelect(name))
    .getAllByRole('option')
    .map((option) => option.textContent ?? '');
}

async function choose(name: string, label: string) {
  await userEvent.selectOptions(roomSelect(name), label);
}

async function submitForm() {
  await act(async () => {
    fireEvent.submit(document.querySelector('form') as HTMLFormElement);
  });
}

function sentPilgrims(path: string) {
  const call = fetchMock.mock.calls.find(([url]) => String(url).includes(path));
  const body = JSON.parse((call as [string, RequestInit])[1].body as string);
  return body.pilgrims as Array<Record<string, unknown>>;
}

async function saveDraft() {
  await userEvent.click(screen.getByRole('button', { name: 'Tussentijds opslaan' }));
  await waitFor(() => expect(sentPilgrims('save-draft')).toBeDefined());
  return sentPilgrims('save-draft');
}

const SELECT_PROMPT = 'Selecteer kamer...';
const ROOM_1 = 'Kamer 1 (2-persoons)';
const ROOM_2 = 'Kamer 2 (2-persoons)';

describe('the room question of the profile form', () => {
  it('offers every booked room separately and requires a choice', () => {
    renderForm([MAIN, SECOND], offerOf(TWO_DOUBLES, 4));

    expect(optionsOf('Amina Booker')).toEqual([SELECT_PROMPT, ROOM_1, ROOM_2]);
    expect(roomSelect('Amina Booker')).toBeRequired();
    expect(roomSelect('Youssef Tahiri')).toBeRequired();
  });

  it('offers a 4-person and a 2-person room with their own numbers', () => {
    const offer = buildRoomOffer({
      rooms: [room(1, '4-persoons', 1, 4), room(2, DOUBLE, 1)],
      roomSelection: [
        { room_type_label: '4-persoons', quantity: 4 },
        { room_type_label: DOUBLE, quantity: 2 },
      ],
      outsiders: [],
    });

    renderForm([MAIN], offer);

    expect(optionsOf('Amina Booker')).toEqual([
      SELECT_PROMPT,
      'Kamer 1 (4-persoons)',
      'Kamer 2 (2-persoons)',
    ]);
  });

  it('keeps a single option for one booked room', () => {
    renderForm([MAIN], offerOf([room(1, DOUBLE, 1)], 1));

    expect(optionsOf('Amina Booker')).toEqual([SELECT_PROMPT, ROOM_1]);
  });

  it('stops offering a room to a third person once two persons chose it', async () => {
    renderForm([MAIN, SECOND, THIRD], offerOf(TWO_DOUBLES, 3));

    await choose('Amina Booker', ROOM_1);
    await choose('Youssef Tahiri', ROOM_1);

    expect(optionsOf('Khadija Bennani')).toEqual([SELECT_PROMPT, ROOM_2]);
    expect(optionsOf('Amina Booker')).toEqual([SELECT_PROMPT, ROOM_1, ROOM_2]);
    expect(optionsOf('Youssef Tahiri')).toEqual([SELECT_PROMPT, ROOM_1, ROOM_2]);
  });

  it('partial link: hides a room filled outside the link, offers a half filled one', () => {
    const filled = [
      { roomType: DOUBLE, roomNumber: 1 },
      { roomType: DOUBLE, roomNumber: 1 },
      { roomType: DOUBLE, roomNumber: 2 },
    ];

    renderForm([SECOND], offerOf(TWO_DOUBLES, 4, filled));

    expect(optionsOf('Youssef Tahiri')).toEqual([SELECT_PROMPT, ROOM_2]);
  });

  it('gives a person without a bed the main booker room and sends no room', async () => {
    renderForm([MAIN, BABY], offerOf(TWO_DOUBLES, 2));

    expect(screen.getByText('Zelfde kamer als Amina Booker')).toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: 'Nora Baby:' })).not.toBeInTheDocument();

    await choose('Amina Booker', ROOM_2);
    await submitForm();

    const [main, baby] = sentPilgrims('process-completion');
    expect(main).toMatchObject({ preferred_roomtype: DOUBLE, preferred_room_number: 2 });
    expect(baby).not.toHaveProperty('preferred_roomtype');
    expect(baby).not.toHaveProperty('preferred_room_number');
  });

  it('partial link: names the main booker who is not on the link', () => {
    renderForm([BABY], offerOf(TWO_DOUBLES, 2), { mainBooker: MAIN });

    expect(screen.getByText('Zelfde kamer als Amina Booker')).toBeInTheDocument();
  });

  it('sends type and number with the draft, and null while nothing is chosen', async () => {
    renderForm([MAIN, SECOND, BABY], offerOf(TWO_DOUBLES, 4));

    await choose('Amina Booker', ROOM_1);
    const [main, second, baby] = await saveDraft();

    expect(main).toMatchObject({ preferred_roomtype: DOUBLE, preferred_room_number: 1 });
    expect(second).toMatchObject({ preferred_roomtype: null, preferred_room_number: null });
    expect(baby).not.toHaveProperty('preferred_room_number');
  });

  it('saves a cleared choice as cleared', async () => {
    renderForm(
      [{ ...MAIN, preferred_roomtype: DOUBLE, preferred_room_number: 1 }],
      offerOf(TWO_DOUBLES, 2),
    );

    await userEvent.selectOptions(roomSelect('Amina Booker'), '');
    const [main] = await saveDraft();

    expect(main).toMatchObject({ preferred_roomtype: null, preferred_room_number: null });
  });

  it('shows the saved choices again when the form is reopened', () => {
    renderForm(
      [
        { ...MAIN, preferred_roomtype: DOUBLE, preferred_room_number: 2 },
        { ...SECOND, preferred_roomtype: DOUBLE, preferred_room_number: 2 },
      ],
      offerOf(TWO_DOUBLES, 4),
    );

    expect(roomSelect('Amina Booker')).toHaveDisplayValue(ROOM_2);
    expect(roomSelect('Youssef Tahiri')).toHaveDisplayValue(ROOM_2);
  });

  it('asks again for a choice of a room type without a number (older data)', async () => {
    renderForm([{ ...MAIN, preferred_roomtype: DOUBLE }], offerOf(TWO_DOUBLES, 2));

    expect(roomSelect('Amina Booker')).toHaveDisplayValue(SELECT_PROMPT);
    const [main] = await saveDraft();
    expect(main).toMatchObject({ preferred_roomtype: DOUBLE, preferred_room_number: null });
  });

  it('refuses a submit without a room and names who has to choose', async () => {
    renderForm([MAIN, SECOND], offerOf(TWO_DOUBLES, 4));
    await choose('Amina Booker', ROOM_1);

    await submitForm();

    expect(toast.error).toHaveBeenCalledWith('Kies een kamer voor: Youssef Tahiri.', {
      duration: 5000,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks no room without booked rooms', async () => {
    renderForm([MAIN], offerOf([], 0));

    expect(screen.queryByText('Wie slaapt in welke kamer?')).not.toBeInTheDocument();
    await submitForm();

    expect(sentPilgrims('process-completion')[0]).not.toHaveProperty('preferred_room_number');
  });
});

const FULL = 'Deze kamer is al vol. Kies een andere kamer.';

/** Room 1 has been filled by others while the form was open. */
const ROOM_1_FILLED = offerOf(TWO_DOUBLES, 3, [
  { roomType: DOUBLE, roomNumber: 1 },
  { roomType: DOUBLE, roomNumber: 1 },
]);

function answerWith(status: number, body: Record<string, unknown>) {
  return { ok: status < 400, status, json: async () => body };
}

function refuse(path: string, status: number, body: Record<string, unknown>) {
  fetchMock.mockImplementation(async (url: string) =>
    String(url).includes(path) ? answerWith(status, body) : answerWith(200, { ok: true }),
  );
}

describe('a refused room choice', () => {
  it.each([
    ['submit', 'process-completion', submitForm],
    [
      'draft save',
      'save-draft',
      () => userEvent.click(screen.getByRole('button', { name: 'Tussentijds opslaan' })),
    ],
  ])('on %s shows the message and stops offering the full room', async (_name, path, save) => {
    refuse(path, 400, { code: 'VALIDATION_FAILED', error: FULL });
    const reload = vi.fn().mockResolvedValue(ROOM_1_FILLED);
    renderForm([SECOND], offerOf(TWO_DOUBLES, 3), { reload });
    await choose('Youssef Tahiri', ROOM_1);

    await save();

    expect(toast.error).toHaveBeenCalledWith(FULL, { duration: 5000 });
    await waitFor(() => expect(optionsOf('Youssef Tahiri')).toEqual([SELECT_PROMPT, ROOM_2]));
    expect(roomSelect('Youssef Tahiri')).toHaveDisplayValue(SELECT_PROMPT);
    expect(reload).toHaveBeenCalledWith('tok');
  });

  it('keeps the choices that still fit and clears the one that does not', async () => {
    refuse('process-completion', 400, { code: 'VALIDATION_FAILED', error: FULL });
    const fresh = offerOf(TWO_DOUBLES, 4, [{ roomType: DOUBLE, roomNumber: 1 }]);
    renderForm([MAIN, SECOND, THIRD], offerOf(TWO_DOUBLES, 4), { reload: async () => fresh });
    await choose('Amina Booker', ROOM_1);
    await choose('Youssef Tahiri', ROOM_2);
    await choose('Khadija Bennani', ROOM_1);

    await submitForm();

    await waitFor(() => expect(roomSelect('Khadija Bennani')).toHaveDisplayValue(SELECT_PROMPT));
    expect(roomSelect('Amina Booker')).toHaveDisplayValue(ROOM_1);
    expect(roomSelect('Youssef Tahiri')).toHaveDisplayValue(ROOM_2);
  });

  it('keeps the form as it is when the rooms cannot be read again', async () => {
    refuse('process-completion', 400, { code: 'VALIDATION_FAILED', error: FULL });
    const reload = vi.fn().mockRejectedValue(new Error('offline'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderForm([SECOND], offerOf(TWO_DOUBLES, 2), { reload });
    await choose('Youssef Tahiri', ROOM_1);

    await submitForm();

    expect(toast.error).toHaveBeenCalledWith(FULL, { duration: 5000 });
    expect(roomSelect('Youssef Tahiri')).toHaveDisplayValue(ROOM_1);
  });

  it('still keeps the entered data when a version conflict hides a full room', async () => {
    const drafts: unknown[] = [];
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => {
      if (String(url).includes('process-completion')) {
        return answerWith(409, { code: 'BOOKING_VERSION_CONFLICT' });
      }
      drafts.push(JSON.parse(init.body as string).pilgrims[0]);
      return drafts.length === 1 ? answerWith(400, { error: FULL }) : answerWith(200, { ok: true });
    });
    renderForm([SECOND], offerOf(TWO_DOUBLES, 2));
    await choose('Youssef Tahiri', ROOM_1);

    await submitForm();

    await waitFor(() => expect(drafts).toHaveLength(2));
    expect(drafts[0]).toMatchObject({ preferred_room_number: 1 });
    expect(drafts[1]).not.toHaveProperty('preferred_room_number');
    expect(drafts[1]).toMatchObject({ first_name: 'Youssef' });
  });
});
