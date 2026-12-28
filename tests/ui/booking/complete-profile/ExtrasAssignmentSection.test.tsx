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

const PILGRIMS = [
  { id: 'p1', name: 'Ali Jansen' },
  { id: 'p2', name: 'Sara Jansen' },
  { id: 'p3', name: 'Nora Baby' },
  { id: 'p4', name: 'Omar Jansen' },
];

const DINER: BookedExtraAssignment = {
  extra_code: 'diner',
  extra_name: 'Diner met een erg lange naam die over meerdere regels moet kunnen lopen',
  booked_quantity: 2,
  assigned_quantity: 0,
  assignments: [],
};

function Harness({ automatic = [] }: { automatic?: BookedExtraAssignment[] }) {
  const [quantities, setQuantities] = useState(buildInitialQuantities([DINER]));
  return (
    <ExtrasAssignmentSection
      manualExtras={[DINER]}
      automaticExtras={automatic}
      pilgrims={PILGRIMS}
      quantities={quantities}
      settings={SETTINGS}
      onChange={(extraCode, pilgrimId, delta) =>
        setQuantities((previous) =>
          changeQuantity(previous, { extraCode, pilgrimId, delta, bookedQuantity: 2 }),
        )
      }
    />
  );
}

describe('ExtrasAssignmentSection', () => {
  it('lists every pilgrim, including a baby, and counts down the remainder', async () => {
    render(<Harness />, { wrapper });
    const section = screen.getByTestId('extra-section-diner');
    expect(within(section).getAllByRole('listitem')).toHaveLength(4);
    expect(within(section).getByText('Nora Baby')).toBeTruthy();
    expect(screen.getByTestId('extra-remaining-diner').textContent).toContain(
      'Nog toe te wijzen: 2',
    );

    await userEvent.click(within(section).getByLabelText(/Meer: .* voor Nora Baby/));
    expect(screen.getByTestId('extra-remaining-diner').textContent).toContain(
      'Nog toe te wijzen: 1',
    );
  });

  it('disables all plus buttons once everything is assigned', async () => {
    render(<Harness />, { wrapper });
    await userEvent.click(screen.getByLabelText(/Meer: .* voor Ali Jansen/));
    await userEvent.click(screen.getByLabelText(/Meer: .* voor Sara Jansen/));

    expect(screen.getByTestId('extra-remaining-diner').textContent).toContain(
      'Nog toe te wijzen: 0',
    );
    expect((screen.getByLabelText(/Meer: .* voor Omar Jansen/) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('shows a short confirmation for auto-assigned extras', () => {
    const bagage: BookedExtraAssignment = {
      extra_code: 'bagage',
      extra_name: 'Extra bagage',
      booked_quantity: 4,
      assigned_quantity: 4,
      assignments: [],
    };
    render(<Harness automatic={[bagage]} />, { wrapper });
    expect(screen.getByTestId('extras-auto-assigned').textContent).toContain('Extra bagage');
  });
});
