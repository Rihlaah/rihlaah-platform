import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import BookingExtrasEditor from '@/components/dashboard/BookingExtrasEditor';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #804: a hotel upgrade on the booking page.

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;
beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mutateAsync = vi.fn();
const roomCheck = vi.fn();
let adminEntered = false;
let data: unknown[] = [];

vi.mock('@/hooks/queries/useBookedExtras', () => ({
  useBookingExtrasAssignment: () => ({ data }),
  useSaveExtraAssignment: () => ({ mutateAsync, isPending: false }),
  requestPartialRoomCheck: (id: string) => roomCheck(id),
  useIsAdminEnteredBooking: () => adminEntered,
  useTripHotelNames: () => new Map([['address', 'The Address']]),
}));

const upgrade = (assignments: Array<{ booking_pilgrim_id: string; quantity: number }>) => ({
  extra_code: 'UP',
  extra_name: 'Hotel-upgrade The Address',
  price_type: 'per_person',
  unit_price: 600,
  booked_quantity: 1,
  assigned_quantity: assignments.length,
  show_in_guide_pilgrim_list: false,
  assignments,
});
const selection = [
  { extra_code: 'UP', category: 'hotel_upgrade', trip_accommodation_id: 'address', quantity: 1 },
];
const pilgrims = [
  { id: 'k', name: 'Khalid', isMain: true, hasBed: true },
  { id: 's', name: 'Samira', hasBed: true },
  { id: 'n', name: 'Noor', hasBed: false },
];

function renderEditor(assignments = [{ booking_pilgrim_id: 'k', quantity: 1 }]) {
  data = [upgrade(assignments)];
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
  roomCheck.mockReset().mockResolvedValue(undefined);
  adminEntered = false;
});

describe('the hotel upgrade on the booking page', () => {
  it('refuses a person without a bed and says where that person sleeps', async () => {
    const user = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: /Minder:.*Khalid/ }));

    expect(screen.getByRole('button', { name: /Meer:.*Noor/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Meer:.*Samira/ })).toBeEnabled();
    expect(screen.getByTestId('upgrade-roomless')).toHaveTextContent(
      'Noor heeft geen bed en kan geen hotelupgrade krijgen. Noor slaapt in het hotel van de hoofdboeker, Khalid (The Address).',
    );
  });

  it('warns that the room is released and checks the rooms after saving', async () => {
    const user = renderEditor();
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: /Minder:.*Khalid/ }));
    await user.click(screen.getByRole('button', { name: /Meer:.*Samira/ }));

    expect(screen.getByTestId('upgrade-release')).toHaveTextContent('wordt vrijgemaakt');
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    await waitFor(() => expect(roomCheck).toHaveBeenCalledWith('booking-1'));
  });

  it('asks to assign an upgrade that nobody has yet, naming an admin booking', () => {
    adminEntered = true;
    renderEditor([]);

    expect(screen.getByTestId('upgrade-unassigned')).toHaveTextContent(
      '1 hotelupgrade is nog niet toegewezen. Kies de pelgrim vóór je de kamers indeelt.',
    );
    expect(screen.getByText('Ingevoerd in rihlaah-admin')).toBeInTheDocument();
  });
});
