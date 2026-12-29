import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import BookingExtrasEditor from '@/components/dashboard/BookingExtrasEditor';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Cards #804 and #812: a hotel upgrade on the booking page is for the whole booking, so it is shown
// and not edited here.

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;
beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mutateAsync = vi.fn();
let data: unknown[] = [];

vi.mock('@/hooks/queries/useBookedExtras', () => ({
  useBookingExtrasAssignment: () => ({ data }),
  useSaveExtraAssignment: () => ({ mutateAsync, isPending: false }),
  useTripHotelNames: () => new Map([['address', 'The Address']]),
}));

const upgrade = (assignments: Array<{ booking_pilgrim_id: string; quantity: number }>) => ({
  extra_code: 'UP',
  extra_name: 'Hotel-upgrade The Address',
  price_type: 'per_person',
  unit_price: 600,
  booked_quantity: 2,
  assigned_quantity: assignments.length,
  show_in_guide_pilgrim_list: false,
  assignments,
});
const baggage = {
  extra_code: 'BAG',
  extra_name: 'Extra bagage',
  price_type: 'per_person',
  unit_price: 90,
  booked_quantity: 1,
  assigned_quantity: 1,
  show_in_guide_pilgrim_list: false,
  assignments: [{ booking_pilgrim_id: 'k', quantity: 1 }],
};
const selection = [
  { extra_code: 'UP', category: 'hotel_upgrade', trip_accommodation_id: 'address', quantity: 2 },
];
const pilgrims = [
  { id: 'k', name: 'Khalid', isMain: true, hasBed: true },
  { id: 's', name: 'Samira', hasBed: true },
  { id: 'n', name: 'Noor', hasBed: false },
];
const heldByBoth = [
  { booking_pilgrim_id: 'k', quantity: 1 },
  { booking_pilgrim_id: 's', quantity: 1 },
];

function renderEditor(rows: unknown[]) {
  data = rows;
  render(
    <BookingExtrasEditor
      bookingId="booking-1"
      tripId="trip-1"
      tripStartDate="2999-01-01"
      isCancelled={false}
      pilgrims={pilgrims}
      extrasSelection={selection}
    />,
    { wrapper },
  );
  return userEvent.setup();
}

beforeEach(() => {
  mutateAsync.mockReset().mockResolvedValue(undefined);
});

describe('the hotel upgrade on the booking page', () => {
  it('is read-only with the sentence that points to Boeking wijzigen', () => {
    renderEditor([upgrade(heldByBoth)]);

    expect(screen.getByTestId('upgrade-whole-booking')).toHaveTextContent(
      'Geldt voor de hele boeking. Wijzig dit via Boeking wijzigen.',
    );
    expect(screen.queryByRole('button', { name: 'Bewerken' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Meer|Minder/ })).not.toBeInTheDocument();
  });

  it('has no plus or minus buttons for the upgrade, and working ones for baggage', async () => {
    const user = renderEditor([upgrade(heldByBoth), baggage]);
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));

    expect(screen.getByTestId('extra-section-UP')).toHaveTextContent(
      'Geldt voor de hele boeking. Wijzig dit via Boeking wijzigen.',
    );
    expect(screen.queryByRole('button', { name: /Hotel-upgrade/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Minder:.*Extra bagage.*Khalid/ }));
    await user.click(screen.getByRole('button', { name: /Meer:.*Extra bagage.*Samira/ }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mutateAsync).toHaveBeenCalledTimes(1);
    expect(mutateAsync).toHaveBeenCalledWith({
      payload: { extra_code: 'BAG', assignments: [{ booking_pilgrim_id: 's', quantity: 1 }] },
    });
  });

  it('warns about no unassigned upgrade and does not hold back saving the other extras', async () => {
    const user = renderEditor([upgrade([]), baggage]);

    expect(screen.queryByTestId('upgrade-unassigned')).not.toBeInTheDocument();
    expect(screen.queryByText(/nog niet toegewezen/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: /Minder:.*Extra bagage.*Khalid/ }));
    await user.click(screen.getByRole('button', { name: /Meer:.*Extra bagage.*Samira/ }));

    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeEnabled();
  });

  it('says where a person without a bed sleeps', async () => {
    const user = renderEditor([upgrade(heldByBoth), baggage]);
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));

    expect(screen.getByTestId('upgrade-roomless')).toHaveTextContent(
      'Noor heeft geen bed en kan geen hotelupgrade krijgen. Noor slaapt in het hotel van de hoofdboeker, Khalid (The Address).',
    );
  });
});
