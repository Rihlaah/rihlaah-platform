import React from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../stubs/intl-wrapper';

import type * as UseBookingsModule from '@/hooks/queries/useBookings';

import BookingDetailPage from '@/app/dashboard/organisator/boekingen/[id]/page';

// Card #240 P3: an organiser looking at a booking with a fixed-price person
// type (e.g. "Kinderen zonder bed") must see that fixed line on the booking
// detail page. This drives the page through a mocked useBooking() response
// that carries `person_types` (the resolved config the organizer-booking-detail
// edge function will return) and asserts the fixed line renders, instead of
// the pilgrim being priced as a default adult.

const BOOKING_ID = '33333333-3333-3333-3333-333333333333';
const pushMock = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  usePathname: () => `/dashboard/organisator/boekingen/${BOOKING_ID}`,
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({ id: BOOKING_ID }),
}));

vi.mock('@/hooks/useDashboardGuard', () => ({
  useDashboardGuard: () => undefined,
}));

vi.mock('@/components/layout/OrganizerHeader', () => ({
  default: () => <div data-testid="organizer-header-stub" />,
}));

// useCompletionToken() reads booking_completion_tokens directly via the
// browser Supabase client on mount; resolve it to "no token yet" so the page
// doesn't hang or throw.
vi.mock('@/lib/supabase/client', () => {
  const builder = {
    select: () => builder,
    eq: () => builder,
    order: () => builder,
    limit: () => builder,
    single: () => Promise.resolve({ data: null, error: null }),
  };
  return { supabase: { from: () => builder } };
});

const bookingFixture = {
  id: BOOKING_ID,
  booking_number: 'BK-0001',
  created_at: '2026-01-01T00:00:00.000Z',
  total_amount: 3300,
  deposit_amount: null,
  payment_status: 'unpaid',
  booking_status: 'confirmed',
  room_selection: [{ room_type_label: 'Standaard', quantity: 1, unit_price_per_person: 1925 }],
  extras_selection: [],
  main_booker: {
    first_name: 'Ahmed',
    last_name: 'Yilmaz',
    email: 'ahmed@example.com',
    phone: '0600000000',
  },
  trip: {
    id: 'trip-1',
    trip_name: 'Umrah Reis',
    start_date: '2026-03-01',
    end_date: '2026-03-10',
    guide_name: null,
  },
  pilgrims: [
    {
      id: 'p-1',
      pilgrim_id: null,
      first_name: 'Ahmed',
      last_name: 'Yilmaz',
      email: 'ahmed@example.com',
      phone: '0600000000',
      type: 'main',
      person_type_label: 'Volwassenen',
      preferred_roomtype: 'Standaard',
      pilgrim: null,
    },
    {
      id: 'p-2',
      pilgrim_id: null,
      first_name: 'Junior',
      last_name: 'Yilmaz',
      email: null,
      phone: null,
      type: 'family',
      person_type_label: 'Kinderen zonder bed',
      preferred_roomtype: null,
      pilgrim: null,
    },
  ],
  notes: [],
  payments: [],
  // Card #240 P3: the resolved person types the edge function will return.
  person_types: [
    {
      name: 'Volwassenen',
      price_rule: { kind: 'none' },
      room_places: 1,
      label_singular: 'Volwassene',
    },
    {
      name: 'Kinderen zonder bed',
      price_rule: { kind: 'fixed', amount: 1375 },
      room_places: 0,
    },
  ],
};

// Only useBooking (the data this test controls) and useBookingInvoices (to
// avoid a real fetch on mount) are replaced; every other export — the write
// mutations BookingNotesSection etc. pull in transitively — stays real,
// which is why the render below needs a real QueryClientProvider.
const useBookingMock = vi.fn();
const useBookingInvoicesMock = vi.fn();
vi.mock('@/hooks/queries/useBookings', async (importOriginal) => {
  const actual = await importOriginal<typeof UseBookingsModule>();
  return {
    ...actual,
    useBooking: (...args: unknown[]) => useBookingMock(...args),
    useBookingInvoices: (...args: unknown[]) => useBookingInvoicesMock(...args),
  };
});

// Mirrors the page's own formatCurrency() exactly. The nl-NL Intl currency
// format inserts a non-breaking space after "€", which Testing Library's
// default whitespace normalizer collapses to a regular space before
// comparing — normalize the same way here so the assertion string matches.
function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })
    .format(amount)
    .replace(/\u00a0/g, ' ');
}

// Card #703: the shared modals read their labels from the catalogs.
const intlProvider = await intlWrapper('nl');

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function wrapper({ children }: { children: React.ReactNode }) {
    return React.createElement(
      QueryClientProvider,
      { client: queryClient },
      React.createElement(intlProvider, null, children),
    );
  }
  return render(<BookingDetailPage />, { wrapper });
}

beforeEach(() => {
  useBookingInvoicesMock.mockReset().mockReturnValue({ data: [], isPending: false });
  useBookingMock.mockReset().mockReturnValue({
    data: { booking: bookingFixture },
    isPending: false,
    error: null,
    refetch: vi.fn(),
  });
});

describe('Card #240 P3: booking detail page renders fixed lines from person_types', () => {
  it('shows a fixed-price line for a roomless person type with a fixed rule', async () => {
    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    // Roomed pilgrim: normal room line with the singular label from config.
    expect(screen.getByText('Volwassene - Standaard')).toBeInTheDocument();
    // Roomless, fixed-rule pilgrim: must show as a fixed line, not be
    // dropped or priced as a default adult.
    expect(screen.getByText('Kinderen zonder bed')).toBeInTheDocument();
  });

  it('falls back to DEFAULT_PERSON_TYPES when person_types is missing (pre-deploy backend)', async () => {
    useBookingMock.mockReturnValue({
      data: { booking: { ...bookingFixture, person_types: undefined } },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(screen.getByText('Volwassene - Standaard')).toBeInTheDocument();
  });
});

// Card #242: the "Producten" table dropped the promo/discount-code line the
// invoice page shows (e.g. "Korting: PROXY150 | 1 | € -160,00 | € -160,00").
// The organizer-booking-detail edge function now returns discount_amount /
// discount_code_name alongside the booking, and the page must render them
// as an extra product line, matching the invoice page's wording exactly.
describe('Card #242: booking detail page renders the discount-code product line', () => {
  it('shows a "Korting: <code>" row with the negative amount when a discount code was applied', async () => {
    useBookingMock.mockReturnValue({
      data: {
        booking: { ...bookingFixture, discount_amount: 160, discount_code_name: 'PROXY150' },
      },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    const discountRow = screen.getByText('Korting: PROXY150').closest('tr');
    expect(discountRow).not.toBeNull();
    // Prijs and Subtotaal cells both show the same negative amount.
    expect(within(discountRow as HTMLElement).getAllByText(formatCurrency(-160))).toHaveLength(2);
  });

  it('renders no "Korting" product row when there is no discount', async () => {
    useBookingMock.mockReturnValue({
      data: { booking: { ...bookingFixture, discount_amount: 0, discount_code_name: null } },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(screen.queryByText(/Korting/)).not.toBeInTheDocument();
  });
});

describe('a long extra name in the product table of the booking', () => {
  it('wraps instead of pushing the amounts off the screen', async () => {
    const name = 'Upgrade The Address Jabal Omar Makkah Hotel';
    useBookingMock.mockReturnValue({
      data: {
        booking: {
          ...bookingFixture,
          extras_selection: [{ name, quantity: 1, unit_price: 150, total_price: 150 }],
        },
      },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByRole('cell', { name })).toHaveClass('whitespace-normal', 'min-w-40');
  });
});

// UC-PLAT-246: at 390 px the three "Beheer" buttons sat in one non-wrapping
// row (~480 px), widening the whole document to 520 px behind the cancel modal.
describe('UC-PLAT-246: booking detail Beheer actions fit a 390 px viewport', () => {
  it('lets the Beheer action buttons wrap onto a new line', async () => {
    renderPage();

    const cancelButton = await screen.findByRole('button', { name: 'Boeking annuleren' });
    const actionRow = cancelButton.parentElement!;
    expect(actionRow).toHaveClass('flex', 'flex-wrap', 'gap-3');
    expect(
      within(actionRow).getByRole('button', { name: 'Stuur betalingsherinnering' }),
    ).toBeInTheDocument();
  });

  // Round 2: the payment summary (w-fit + gap-20 + p-8) could not shrink below 468 px.
  it('lets the payment summary shrink and wrap on a phone while keeping the desktop spacing', async () => {
    renderPage();

    const totalLabel = await screen.findByText('Totaal te betalen');
    const figureColumn = totalLabel.parentElement!;
    const summary = figureColumn.parentElement!;
    expect(summary).toHaveClass('w-full', 'max-w-full', 'flex-wrap', 'gap-6', 'p-4');
    expect(summary).toHaveClass('sm:w-fit', 'sm:gap-20', 'sm:p-8');
    expect(summary).not.toHaveClass('w-fit', 'gap-20', 'p-8');
    expect(figureColumn).toHaveClass('min-w-0');
  });
});

// Card #632: the money position comes from booking_balance (net_paid, refunds,
// credit), not from the rows the page can see.
describe('Card #632: booking detail page shows the balance from booking_balance', () => {
  const TOTAL = 3300;

  function balanceOf(overrides: Partial<Record<string, number>>) {
    return {
      total_amount: TOTAL,
      received: TOTAL,
      refunded: 0,
      refund_pending: 0,
      net_paid: TOTAL,
      balance: 0,
      ...overrides,
    };
  }

  function mockBooking(overrides: Record<string, unknown>) {
    useBookingMock.mockReturnValue({
      data: { booking: { ...bookingFixture, ...overrides } },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });
  }

  it('shows Totaal, Betaald (net_paid), Teruggestort and Openstaand after a partial refund', async () => {
    mockBooking({
      payment_status: 'deposit_paid',
      balance: balanceOf({ refunded: 200, refund_pending: 50, net_paid: 3000, balance: 300 }),
    });

    renderPage();

    const summary = (await screen.findByText('Totaal te betalen')).parentElement!.parentElement!;
    expect(within(summary).getByText(formatCurrency(TOTAL))).toBeInTheDocument();
    expect(within(summary).getByText(formatCurrency(3000))).toBeInTheDocument();
    expect(within(summary).getByText('Teruggestort')).toBeInTheDocument();
    expect(within(summary).getByText(formatCurrency(250))).toBeInTheDocument();
    expect(within(summary).getByText(formatCurrency(300))).toBeInTheDocument();
    expect(within(summary).getByText('Openstaand')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Betaling' })).toBeEnabled();
  });

  it('shows "Tegoed" with the absolute credit instead of Openstaand when balance < 0', async () => {
    mockBooking({
      payment_status: 'overpaid',
      balance: balanceOf({ net_paid: 3400, balance: -100 }),
    });

    renderPage();

    const summary = (await screen.findByText('Totaal te betalen')).parentElement!.parentElement!;
    expect(within(summary).getByText('Tegoed')).toBeInTheDocument();
    expect(within(summary).getByText(formatCurrency(100))).toBeInTheDocument();
    expect(within(summary).queryByText('Openstaand')).not.toBeInTheDocument();
    expect(screen.getAllByText('Tegoed').length).toBeGreaterThan(1);
    expect(screen.getByRole('button', { name: '+ Betaling' })).toBeDisabled();
  });

  it('hides Teruggestort and disables "+ Betaling" for a settled booking', async () => {
    mockBooking({ payment_status: 'paid', balance: balanceOf({}) });

    renderPage();

    await screen.findByText('Totaal te betalen');
    expect(screen.queryByText('Teruggestort')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Betaling' })).toBeDisabled();
  });

  it('falls back to the paid rows when the backend sends no balance (never crashes)', async () => {
    mockBooking({
      payments: [
        {
          id: 'pay-1',
          amount: 1000,
          currency: 'EUR',
          payment_type: 'deposit',
          payment_provider: 'stripe',
          stripe_status: 'paid',
        },
      ],
    });

    renderPage();

    const summary = (await screen.findByText('Totaal te betalen')).parentElement!.parentElement!;
    expect(within(summary).getByText(formatCurrency(1000))).toBeInTheDocument();
    expect(within(summary).getByText(formatCurrency(2300))).toBeInTheDocument();
    expect(within(summary).getByText('Openstaand')).toBeInTheDocument();
  });
});

// Card #634: every invoice and credit note is listed (oldest first) with its
// number, date, amount and label, each opening its own page via ?invoice_id.
function invoiceListItem(fields: Record<string, unknown>) {
  return {
    type: 'invoice',
    created_at: '2026-01-01T00:00:00.000Z',
    invoice_date: null,
    total_amount: 1000,
    credits_invoice_id: null,
    is_current: false,
    ...fields,
  };
}

describe('Card #634: documents card lists every invoice and credit note', () => {
  beforeEach(() => {
    useBookingInvoicesMock.mockReturnValue({
      isPending: false,
      data: [
        invoiceListItem({ id: 'inv-1', invoice_number: 'F-1' }),
        invoiceListItem({
          id: 'cn-1',
          invoice_number: 'C-1',
          type: 'credit_note',
          credits_invoice_id: 'inv-1',
          total_amount: -1000,
        }),
        invoiceListItem({
          id: 'inv-2',
          invoice_number: 'F-2',
          total_amount: 1090,
          is_current: true,
        }),
      ],
    });
  });

  it('shows number, amount and the Gecrediteerd / Creditnota bij / Geldend labels in order', async () => {
    renderPage();

    await screen.findByText('Boeking #BK-0001');
    const numbers = ['F-1', 'C-1', 'F-2'].map((number) => screen.getByText(number));
    expect(numbers[0].compareDocumentPosition(numbers[1])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(numbers[1].compareDocumentPosition(numbers[2])).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByText('Gecrediteerd')).toBeInTheDocument();
    expect(screen.getByText('Creditnota bij F-1')).toBeInTheDocument();
    expect(screen.getByText('Geldend')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(formatCurrency(1090)))).toBeInTheDocument();
  });

  it('opens each document through its own invoice_id', async () => {
    renderPage();

    await screen.findByText('Boeking #BK-0001');
    const buttons = screen.getAllByRole('button', { name: 'Bekijk' });
    fireEvent.click(buttons[1]);

    expect(pushMock).toHaveBeenCalledWith(
      `/dashboard/organisator/boekingen/${BOOKING_ID}/invoice?invoice_id=cn-1`,
    );
  });
});

describe('Card #865: the room overview on the booking page', () => {
  const heading = () => screen.queryByRole('heading', { level: 2, name: 'Kamerverdeling' });

  it('shows the booked rooms when the backend sends them', async () => {
    const roomInventory = [
      { room_type: 'Standaard', room_number: 1, places: 1, display_number: 1 },
    ];
    useBookingMock.mockReturnValue({
      data: { booking: { ...bookingFixture, room_inventory: roomInventory } },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(heading()).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 3, name: 'Kamer 1 (Standaard)' }),
    ).toBeInTheDocument();
  });

  it('leaves the block out for a backend without room_inventory', async () => {
    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(heading()).not.toBeInTheDocument();
  });
});

describe('Card #867: the rooms that stay together on the booking page', () => {
  const heading = () => screen.queryByRole('heading', { level: 2, name: 'Kamers bij elkaar' });
  const roomLinks = {
    group_id: 'group-1',
    bookings: [
      { booking_id: 'booking-2', booking_number: 'BK-0002', main_booker_name: 'Fatima Jansen' },
    ],
  };

  it('shows the linked bookings when the backend sends room_links', async () => {
    useBookingMock.mockReturnValue({
      data: { booking: { ...bookingFixture, room_links: roomLinks } },
      isPending: false,
      error: null,
      refetch: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(heading()).toBeInTheDocument();
    expect(screen.getByText('BK-0002 - Fatima Jansen')).toBeInTheDocument();
  });

  it('leaves the block out for a backend without room_links', async () => {
    renderPage();

    expect(await screen.findByText('Boeking #BK-0001')).toBeInTheDocument();
    expect(heading()).not.toBeInTheDocument();
  });
});
