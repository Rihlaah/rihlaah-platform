import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it } from 'vitest';

import { type BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import ExtrasAssignmentSection from '@/app/booking/complete-profile/ExtrasAssignmentSection';

// Card #802 and #811: who sleeps in the upgrade hotel. A family of two adults and a baby.

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const SETTINGS = {
  primaryColor: '#000000',
  buttonColor: '#000000',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};

const person = (firstName: string, hasBed = true, isMainBooker = false) => ({
  id: firstName,
  name: `${firstName} Bouzid`,
  firstName,
  lastName: 'Bouzid',
  hasBed,
  isMainBooker,
});

const FAMILY = [person('Khalid', true, true), person('Samira'), person('Noor', false)];

const THREE_UPGRADES = 3;

const STAY = {
  upgradeHotelId: 'address',
  upgradeHotelName: 'The Address',
  standardHotelName: 'VOCO',
  city: 'Mekka',
};

const upgrade = (booked: number): BookedExtraAssignment => ({
  extra_code: 'up',
  extra_name: 'Hotel-upgrade The Address',
  booked_quantity: booked,
  assigned_quantity: 0,
  assignments: [],
  max_per_person: 1,
  category: 'hotel_upgrade',
  trip_accommodation_id: 'address',
});

function renderAutomatic(pilgrims = FAMILY, booked = 2) {
  render(
    <ExtrasAssignmentSection
      manualExtras={[]}
      automaticExtras={[upgrade(booked)]}
      pilgrims={pilgrims}
      upgradeStays={[STAY]}
      quantities={{}}
      settings={SETTINGS}
      onChange={() => {}}
    />,
    { wrapper },
  );
}

const plain = (element: HTMLElement) => element.textContent?.replace(/[\u2066-\u2069]/g, '');

describe('everyone with a bed has the upgrade', () => {
  it('shows who has it instead of asking', () => {
    renderAutomatic();
    const summary = screen.getByTestId('upgrade-everyone');

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(plain(summary)).toContain('Familie Bouzid');
    expect(plain(summary)).toContain('Iedereen met een bed heeft de upgrade');
    expect(plain(summary)).toContain('Khalid en Samira slapen in Mekka in The Address.');
    expect(plain(summary)).toContain('Noor slaapt bij de hoofdboeker.');
    expect(screen.queryByTestId('extras-auto-assigned')).not.toBeInTheDocument();
  });

  it('no longer says that the question is skipped or that the booking is split', () => {
    renderAutomatic();
    const section = screen.getByTestId('extras-assignment');

    expect(plain(section)).not.toContain('De vraag wie de upgrade krijgt wordt overgeslagen.');
    expect(plain(section)).not.toContain('verschillende hotels');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows the persons of a link for part of the booking without asking', () => {
    // The link of Samira and Noor: the whole booking has three upgrades, this link two persons.
    renderAutomatic(FAMILY.slice(1), THREE_UPGRADES);
    const summary = screen.getByTestId('upgrade-everyone');

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(plain(summary)).toContain('Iedereen met een bed heeft de upgrade');
    expect(plain(summary)).toContain('Samira slaapt in Mekka in The Address.');
  });
});
