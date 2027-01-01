import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildRoomOffer } from '@/lib/services/booking/complete-profile-rooms';
import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  BookingPilgrim,
  Settings,
} from '@/app/booking/complete-profile/CompleteProfilePilgrimCard';

import CompleteProfileForm from '@/app/booking/complete-profile/CompleteProfileForm';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

/**
 * Card #240 slice P4: the complete-profile form is driven by the booking's
 * resolved person-type config instead of hardcoded "baby" substring checks.
 * See docs/tickets/CARD_240_PERSON_TYPE_PRICING_PLAN.md §3.2 and §11 Q3.
 */

function buildPilgrim(overrides: Partial<BookingPilgrim> & { id: string }): BookingPilgrim {
  return {
    first_name: null,
    last_name: null,
    email: null,
    type: 'dependent',
    birthdate: '1990-01-01',
    gender: 'male',
    phone: null,
    country_code: null,
    address: null,
    postal_code: null,
    city: null,
    country: null,
    person_type_label: null,
    preferred_roomtype: null,
    emergency_contact_name: null,
    emergency_contact_mobile: null,
    emergency_contact_relationship: null,
    passport_document_url: null,
    nationality: null,
    passport_number: null,
    passport_expiry_date: null,
    medical_conditions: null,
    wheelchair: false,
    ...overrides,
  };
}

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

const FOUR_TYPE_CONFIG: PersonTypeConfig[] = [
  {
    name: 'Volwassenen',
    label_singular: 'Volwassene',
    active: true,
    sortOrder: 1,
    room_places: 1,
    price_rule: { kind: 'none' },
  },
  {
    name: 'Kind met bed',
    label_singular: 'Kind (met bed)',
    active: true,
    sortOrder: 2,
    room_places: 1,
    price_rule: { kind: 'none' },
  },
  {
    name: 'Kinderen zonder bed',
    label_singular: 'Kind (zonder bed)',
    active: true,
    sortOrder: 3,
    room_places: 0,
    price_rule: { kind: 'none' },
  },
  {
    name: "Baby's",
    label_singular: 'Baby',
    active: true,
    sortOrder: 4,
    room_places: 0,
    price_rule: { kind: 'none' },
  },
];

const mainBooker = buildPilgrim({
  id: 'p-main',
  type: 'main',
  first_name: 'Amina',
  last_name: 'Booker',
  person_type_label: 'Volwassenen',
});
const kindMetBed = buildPilgrim({
  id: 'p-kmb',
  first_name: 'Youssef',
  last_name: 'Kind',
  person_type_label: 'Kind met bed',
});
const kinderenZonderBed = buildPilgrim({
  id: 'p-kzb',
  first_name: 'Sara',
  last_name: 'Klein',
  person_type_label: 'Kinderen zonder bed',
  // Simulates a legacy/backend-set value: a roomless traveler must never
  // count against room availability for the others, even if this is set.
  preferred_roomtype: 'Eenpersoonskamer',
});
const baby = buildPilgrim({
  id: 'p-baby',
  first_name: 'Nora',
  last_name: 'Baby',
  person_type_label: "Baby's",
});

/** Card #865: the booked rooms the form offers. */
const ROOM_OFFER = buildRoomOffer({
  rooms: [{ room_type: 'Eenpersoonskamer', room_number: 1, places: 1, display_number: 1 }],
  roomSelection: [{ room_type_label: 'Eenpersoonskamer', quantity: 1 }],
  outsiders: [],
});

function buildBooking(pilgrims: BookingPilgrim[]) {
  return {
    id: 'booking-1',
    booking_number: 'B-1',
    total_amount: 1000,
    deposit_amount: null,
    payment_status: 'unpaid',
    booking_status: 'draft',
    organization_id: ORGANIZATION.id,
    room_selection: [{ room_type_label: 'Eenpersoonskamer', quantity: 1 }],
    trip: { id: 'trip-1', trip_name: 'Umrah 2026', start_date: null, end_date: null },
    booking_pilgrims: pilgrims,
  };
}

function headerLabels(): string[] {
  return screen
    .getAllByText(/^Pelgrim \d+ \(/)
    .map((node) => node.textContent)
    .filter((text): text is string => text !== null);
}

function pilgrimCard(headerText: string): HTMLElement {
  const header = screen.getByText(headerText);
  const card = header.closest('.overflow-hidden');
  if (!card) {
    throw new Error(`No card found for header "${headerText}"`);
  }
  return card as HTMLElement;
}

function roomRowControl(pilgrimName: string): Element | null {
  return screen.getByText(`${pilgrimName}:`).nextElementSibling;
}

describe('CompleteProfileForm with a 4-type person config', () => {
  it('orders cards main-booker-first then by sortOrder, with singular config labels', () => {
    render(
      <CompleteProfileForm
        booking={buildBooking([baby, kinderenZonderBed, kindMetBed, mainBooker])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
      />,
      { wrapper },
    );

    expect(headerLabels()).toEqual([
      'Pelgrim 1 (Volwassene)',
      'Pelgrim 2 (Kind (met bed))',
      'Pelgrim 3 (Kind (zonder bed))',
      'Pelgrim 4 (Baby)',
    ]);
  });

  it('shows "Zelfde kamer als ..." with no <select> for roomless travelers', () => {
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kindMetBed, kinderenZonderBed, baby])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
        roomOffer={ROOM_OFFER}
      />,
      { wrapper },
    );

    const kzbControl = roomRowControl('Sara Klein');
    const babyControl = roomRowControl('Nora Baby');

    expect(kzbControl?.tagName).not.toBe('SELECT');
    expect(kzbControl?.textContent).toBe('Zelfde kamer als Amina Booker');
    expect(babyControl?.tagName).not.toBe('SELECT');
    expect(babyControl?.textContent).toBe('Zelfde kamer als Amina Booker');
  });

  it('gives a roomed traveler a real <select> with the room type as an option', () => {
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kindMetBed, kinderenZonderBed, baby])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
        roomOffer={ROOM_OFFER}
      />,
      { wrapper },
    );

    const mainControl = roomRowControl('Amina Booker');
    expect(mainControl?.tagName).toBe('SELECT');
    expect(
      within(mainControl as HTMLElement).getByRole('option', {
        name: 'Kamer 1 (Eenpersoonskamer)',
      }),
    ).toBeInTheDocument();
  });

  it('does not let a roomless traveler with a stray preferred_roomtype reduce availability for others', () => {
    // The single 'Eenpersoonskamer' slot must still be offered to the main
    // booker even though the roomless kinderenZonderBed pilgrim carries a
    // (should-be-ignored) preferred_roomtype for that same room type.
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kinderenZonderBed])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
        roomOffer={ROOM_OFFER}
      />,
      { wrapper },
    );

    const mainControl = roomRowControl('Amina Booker') as HTMLElement;
    expect(mainControl.tagName).toBe('SELECT');
    expect(
      within(mainControl).getByRole('option', { name: 'Kamer 1 (Eenpersoonskamer)' }),
    ).toBeInTheDocument();
  });

  it('pre-ticks the "same as main booker" checkboxes for every roomless traveler, editable', async () => {
    const user = userEvent.setup();
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kindMetBed, kinderenZonderBed, baby])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
      />,
      { wrapper },
    );

    const kzbCard = pilgrimCard('Pelgrim 3 (Kind (zonder bed))');
    await user.click(within(kzbCard).getByRole('button'));

    const contactCheckbox = within(kzbCard).getByRole('checkbox', {
      name: 'Gebruik gegevens van hoofdboeker',
    });
    const addressCheckbox = within(kzbCard).getByRole('checkbox', {
      name: 'Gebruik dezelfde adresgegevens als de hoofdboeker',
    });
    const emergencyCheckbox = within(kzbCard).getByRole('checkbox', {
      name: 'Gebruik dezelfde gegevens van hoofdboeker',
    });

    expect(contactCheckbox).toBeChecked();
    expect(addressCheckbox).toBeChecked();
    expect(emergencyCheckbox).toBeChecked();

    // Still editable, per §11 Q3.
    await user.click(contactCheckbox);
    expect(contactCheckbox).not.toBeChecked();
  });

  it('does NOT pre-tick the "same as main booker" checkboxes for a roomed traveler', async () => {
    const user = userEvent.setup();
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kindMetBed, kinderenZonderBed, baby])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
      />,
      { wrapper },
    );

    const kmbCard = pilgrimCard('Pelgrim 2 (Kind (met bed))');
    await user.click(within(kmbCard).getByRole('button'));

    expect(
      within(kmbCard).getByRole('checkbox', { name: 'Gebruik gegevens van hoofdboeker' }),
    ).not.toBeChecked();
  });
});

describe('CompleteProfileForm with a legacy booking (DEFAULT_PERSON_TYPES)', () => {
  it('orders cards the same as today and shows "Baby" instead of "Baby\'s"', () => {
    const legacyMain = buildPilgrim({
      id: 'p-main',
      type: 'main',
      first_name: 'Amina',
      last_name: 'Booker',
      person_type_label: 'Volwassenen',
    });
    const legacyChild = buildPilgrim({
      id: 'p-child',
      first_name: 'Youssef',
      last_name: 'Kind',
      person_type_label: 'Kinderen',
    });
    const legacyBaby = buildPilgrim({
      id: 'p-baby',
      first_name: 'Nora',
      last_name: 'Baby',
      person_type_label: "Baby's",
    });

    render(
      <CompleteProfileForm
        booking={buildBooking([legacyBaby, legacyChild, legacyMain])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={DEFAULT_PERSON_TYPES}
        roomOffer={ROOM_OFFER}
      />,
      { wrapper },
    );

    expect(headerLabels()).toEqual([
      'Pelgrim 1 (Volwassene)',
      'Pelgrim 2 (Kind)',
      'Pelgrim 3 (Baby)',
    ]);
    expect(screen.queryByText(/Baby's/)).not.toBeInTheDocument();

    const babyControl = roomRowControl('Nora Baby');
    expect(babyControl?.tagName).not.toBe('SELECT');
    expect(babyControl?.textContent).toBe('Zelfde kamer als Amina Booker');
  });
});

describe('CompleteProfileForm with a hotel upgrade (card #802, #811)', () => {
  const upgrade = {
    extra_code: 'up',
    extra_name: 'Upgrade',
    booked_quantity: 2,
    assigned_quantity: 2,
    assignments: [],
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
  };
  const stay = {
    upgradeHotelId: 'address',
    upgradeHotelName: 'The Address',
    standardHotelName: 'VOCO',
    city: 'Mekka',
  };

  it('does not ask who gets the upgrade and says where the baby sleeps', () => {
    render(
      <CompleteProfileForm
        booking={buildBooking([mainBooker, kindMetBed, baby])}
        token="tok"
        settings={SETTINGS}
        organization={ORGANIZATION}
        personTypes={FOUR_TYPE_CONFIG}
        extras={[upgrade]}
        upgradeStays={[stay]}
      />,
      { wrapper },
    );

    expect(screen.queryByTestId('extra-section-up')).not.toBeInTheDocument();
    expect(screen.getByTestId('upgrade-everyone')).toHaveTextContent(
      'Iedereen met een bed heeft de upgrade',
    );
    expect(screen.getByTestId('extras-roomless-note')).toHaveTextContent(/Nora.*Amina/);
  });
});
