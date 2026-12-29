import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import BookingExtrasEditor, {
  EXTRAS_LOCKED_NOTICE,
} from '@/components/dashboard/BookingExtrasEditor';

import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mutateAsync = vi.fn();
const extrasData = [
  {
    extra_code: 'dinner',
    extra_name: 'Diner',
    price_type: 'per_person',
    unit_price: 20,
    booked_quantity: 2,
    assigned_quantity: 2,
    show_in_guide_pilgrim_list: false,
    assignments: [{ booking_pilgrim_id: 'a', quantity: 2 }],
  },
];

vi.mock('@/hooks/queries/useBookedExtras', () => ({
  useBookingExtrasAssignment: () => ({ data: extrasData }),
  useSaveExtraAssignment: () => ({ mutateAsync, isPending: false }),
}));

const pilgrims = [
  { id: 'a', name: 'Aisha Jansen' },
  { id: 'b', name: 'Bilal Jansen' },
];

function renderEditor(tripStartDate: string, isCancelled = false) {
  return render(
    <BookingExtrasEditor
      bookingId="booking-1"
      tripId="trip-1"
      tripStartDate={tripStartDate}
      isCancelled={isCancelled}
      pilgrims={pilgrims}
    />,
    { wrapper },
  );
}

describe('BookingExtrasEditor', () => {
  beforeEach(() => {
    mutateAsync.mockReset();
  });

  it('moves one piece to another pilgrim and saves the new split', async () => {
    mutateAsync.mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderEditor('2999-01-01');
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));

    await user.click(screen.getByRole('button', { name: 'Minder: Diner voor Aisha Jansen' }));
    expect(screen.getByTestId('extra-remaining-dinner')).toHaveTextContent('Nog toe te wijzen: 1');
    expect(screen.getByRole('button', { name: 'Opslaan' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Meer: Diner voor Bilal Jansen' }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      payload: {
        extra_code: 'dinner',
        assignments: [
          { booking_pilgrim_id: 'a', quantity: 1 },
          { booking_pilgrim_id: 'b', quantity: 1 },
        ],
      },
    });
    expect(await screen.findByText(/opgeslagen/)).toBeInTheDocument();
  });

  it('opens in a read-only summary without steppers', () => {
    renderEditor('2999-01-01');

    expect(screen.getByRole('columnheader', { name: 'Extra' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Aantal' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Pelgrim' })).toBeInTheDocument();
    const dataRow = screen.getByRole('cell', { name: 'Aisha Jansen (×2)' }).closest('tr');
    expect(dataRow).toHaveTextContent('Diner');
    expect(dataRow).toHaveTextContent('2');
    expect(screen.queryByRole('button', { name: /Meer:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
  });

  it('discards changes on Annuleren and returns to the summary', async () => {
    const user = userEvent.setup();
    renderEditor('2999-01-01');
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));
    await user.click(screen.getByRole('button', { name: 'Minder: Diner voor Aisha Jansen' }));
    await user.click(screen.getByRole('button', { name: 'Annuleren' }));

    expect(screen.queryByRole('button', { name: /Meer:/ })).toBeNull();
    expect(screen.getByRole('cell', { name: 'Aisha Jansen (×2)' })).toBeInTheDocument();
  });

  it('shows the Dutch message when the backend rejects the save', async () => {
    mutateAsync.mockRejectedValue(new Error('QUANTITY_SUM_MISMATCH'));
    const user = userEvent.setup();
    renderEditor('2999-01-01');
    await user.click(screen.getByRole('button', { name: 'Bewerken' }));

    await user.click(screen.getByRole('button', { name: 'Minder: Diner voor Aisha Jansen' }));
    await user.click(screen.getByRole('button', { name: 'Meer: Diner voor Bilal Jansen' }));
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/geboekte stuks/));
  });

  it('is read-only from the start date', () => {
    renderEditor('2000-01-01');

    expect(screen.getByText(EXTRAS_LOCKED_NOTICE)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Meer:/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bewerken' })).toBeNull();
  });

  it('is read-only for a cancelled booking', () => {
    renderEditor('2999-01-01', true);

    expect(screen.queryByRole('button', { name: 'Opslaan' })).toBeNull();
  });

  it.each([
    ['en', 'Extras per pilgrim', 'Still to assign'],
    ['ar', 'الإضافات لكل مسافر', 'المتبقي للتوزيع'],
  ] as const)('shows the %s summary titles', async (locale, title, unassigned) => {
    extrasData[0].assignments = [];
    try {
      render(
        <BookingExtrasEditor
          bookingId="booking-1"
          tripId="trip-1"
          tripStartDate="2999-01-01"
          isCancelled={false}
          pilgrims={pilgrims}
        />,
        { wrapper: await intlWrapper(locale) },
      );
      expect(screen.getByText(title)).toBeInTheDocument();
      expect(screen.getByText(unassigned)).toBeInTheDocument();
    } finally {
      extrasData[0].assignments = [{ booking_pilgrim_id: 'a', quantity: 2 }];
    }
  });

  it('wraps a long extra name in the summary table', () => {
    renderEditor('2999-01-01');

    expect(screen.getByRole('cell', { name: 'Diner' })).toHaveClass(
      'whitespace-normal',
      'min-w-40',
    );
  });
});
