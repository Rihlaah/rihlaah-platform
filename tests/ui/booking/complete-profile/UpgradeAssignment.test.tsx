import { useState } from 'react';

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it } from 'vitest';

import {
  type BookedExtraAssignment,
  buildInitialQuantities,
  changeQuantity,
} from '@/lib/booking-extras/extras-assignment';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import ExtrasAssignmentSection from '@/app/booking/complete-profile/ExtrasAssignmentSection';

// Card #802: who sleeps in the upgrade hotel. A family of two adults and a baby.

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

function Manual({ pilgrims = FAMILY }) {
  const [quantities, setQuantities] = useState(buildInitialQuantities([upgrade(1)]));
  return (
    <ExtrasAssignmentSection
      manualExtras={[upgrade(1)]}
      automaticExtras={[]}
      pilgrims={pilgrims}
      upgradeStays={[STAY]}
      quantities={quantities}
      settings={SETTINGS}
      onChange={(extraCode, pilgrimId, delta) =>
        setQuantities((previous) =>
          changeQuantity(previous, { extraCode, pilgrimId, delta, bookedQuantity: 1 }),
        )
      }
    />
  );
}

function renderAutomatic() {
  render(
    <ExtrasAssignmentSection
      manualExtras={[]}
      automaticExtras={[upgrade(2)]}
      pilgrims={FAMILY}
      upgradeStays={[STAY]}
      quantities={{}}
      settings={SETTINGS}
      onChange={() => {}}
    />,
    { wrapper },
  );
}

const plain = (element: HTMLElement) => element.textContent?.replace(/[\u2066-\u2069]/g, '');

describe('choosing who gets the upgrade', () => {
  it('lists only the persons with a bed and explains where the baby goes', () => {
    render(<Manual />, { wrapper });
    const section = screen.getByTestId('extra-section-up');

    expect(within(section).getAllByRole('listitem')).toHaveLength(2);
    expect(plain(section)).toContain('max. 1 per persoon');
    expect(plain(screen.getByTestId('extras-roomless-note'))).toBe(
      'Noor heeft geen bed en staat niet in deze lijst. Noor gaat mee met de hoofdboeker, Khalid.',
    );
  });

  it('says that the booking sleeps in different hotels once the upgrade is given out', async () => {
    render(<Manual />, { wrapper });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    await userEvent.click(screen.getByLabelText(/Meer: .* voor .*Khalid/));

    expect(plain(screen.getByRole('alert'))).toBe(
      'Jullie slapen in Mekka in verschillende hotels. Khalid in The Address, Samira in VOCO.',
    );
  });

  it('leaves the note out when everyone has a bed', () => {
    render(<Manual pilgrims={FAMILY.slice(0, 2)} />, { wrapper });

    expect(screen.queryByTestId('extras-roomless-note')).not.toBeInTheDocument();
  });
});

describe('everyone with a bed has the upgrade', () => {
  it('shows who has it instead of asking', () => {
    renderAutomatic();
    const summary = screen.getByTestId('upgrade-everyone');

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(plain(summary)).toContain('Familie Bouzid');
    expect(plain(summary)).toContain('Iedereen met een bed heeft de upgrade');
    expect(plain(summary)).toContain('Khalid en Samira slapen in Mekka in The Address.');
    expect(plain(summary)).toContain('Noor slaapt bij de hoofdboeker.');
    expect(plain(summary)).toContain('De vraag wie de upgrade krijgt wordt overgeslagen.');
    expect(screen.queryByTestId('extras-auto-assigned')).not.toBeInTheDocument();
  });
});
