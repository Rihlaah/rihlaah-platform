import { Profiler } from 'react';

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CustomCheckoutTemplateProps } from '@/components/booking/templates/TemplateRegistry';

// next/font/google needs Next's bundler transform; Vitest imports the file raw.
vi.mock('next/font/google', () => {
  const font = () => ({ className: 'font-mock', variable: 'font-variable-mock' });
  return { Cinzel: font, Work_Sans: font, Oswald: font };
});

const trackEvent = vi.fn().mockResolvedValue(undefined);
const useBookingAnalyticsMock = vi.fn((..._args: unknown[]) => ({
  trackEvent,
  sessionId: null,
  deviceType: 'desktop',
}));
vi.mock('@/hooks/useBookingAnalytics', () => ({
  useBookingAnalytics: (...args: unknown[]) => useBookingAnalyticsMock(...args),
}));
vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(),
}));

const { default: DemoTravelsBookingPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsBookingPage');

const baseProps: CustomCheckoutTemplateProps = {
  trip: {
    id: 'trip-1',
    trip_name: 'Umrah december',
    start_date: '2026-12-20',
    end_date: '2026-12-29',
  },
  durationDays: 10,
  formattedPrice: '2.395',
  modalConfig: {},
  longInfo: null,
  faq: null,
  flights: [],
  personTypes: [
    {
      name: 'Volwassenen',
      description: 'Vanaf 12 jaar',
      active: true,
      sortOrder: 1,
      price_rule: { kind: 'none' },
      room_places: 1,
    },
  ],
  depositEnabled: true,
  depositPercentage: 30,
  paymentProviders: { ideal: true, cash: true },
  roomtypes: [{ id: 'room-2', room_type: '2-persoons', price_per_person: 2395 }],
  extras: [],
  tripId: 'trip-1',
  organizationId: 'org-1',
  isSoldOut: false,
  headerImageUrl: null,
  org: { companyName: 'Demo Travels', phone: null, email: null, website: null, logoUrl: null },
  siblingTrips: [],
  orgSlug: 'demo-travels',
  tripSlug: 'umrah-december',
};

const fetchMock = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: { ...originalLocation, hostname: 'localhost', href: '' },
  });
});

afterEach(() => {
  fetchMock.mockReset();
  trackEvent.mockClear();
  useBookingAnalyticsMock.mockClear();
  vi.unstubAllGlobals();
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

function continueButton() {
  return screen.getByRole('button', { name: 'Verder naar gegevens' });
}

async function completeStepOne() {
  await userEvent.click(screen.getByRole('button', { name: 'Meer Volwassenen' }));
  await userEvent.click(screen.getByRole('button', { name: 'Meer 2 Persoonskamer' }));
  await userEvent.click(continueButton());
}

async function fillMainBooker() {
  await userEvent.click(screen.getByRole('radio', { name: 'De heer' }));
  await userEvent.type(screen.getByLabelText('Voornaam'), 'Yusuf');
  await userEvent.type(screen.getByLabelText('Achternaam'), 'Demo');
  await userEvent.type(screen.getByLabelText('Adres'), 'Damrak 1');
  await userEvent.type(screen.getByLabelText('Postcode'), '1012 LG');
  await userEvent.type(screen.getByLabelText('Stad'), 'Amsterdam');
  await userEvent.selectOptions(screen.getByLabelText('Land'), 'Nederland');
  await userEvent.type(screen.getByLabelText('Geboortedatum'), '1990-01-01');
  await userEvent.type(screen.getByLabelText('Telefoon'), '0612345678');
  await userEvent.type(screen.getByLabelText('E-mailadres'), 'yusuf@example.test');
}

function jsonResponse(body: unknown): Response {
  return { ok: true, json: () => Promise.resolve(body) } as Response;
}

describe('DemoTravelsBookingPage', () => {
  it('renders the trip name, meta line and from-price', () => {
    render(<DemoTravelsBookingPage {...baseProps} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Umrah december' })).toBeInTheDocument();
    expect(
      screen.getByText('20 december 2026 – 29 december 2026 · 10 dagen · Vanaf € 2.395 p.p.'),
    ).toBeInTheDocument();
  });

  it('fires interaction_persons from the persons stepper', async () => {
    render(<DemoTravelsBookingPage {...baseProps} />);

    await userEvent.click(screen.getByRole('button', { name: 'Meer Volwassenen' }));

    expect(trackEvent).toHaveBeenCalledWith('interaction_persons', {
      personType: 'Volwassenen',
      delta: 1,
    });
  });

  it('keeps continuing disabled until the rooms match the persons', async () => {
    render(<DemoTravelsBookingPage {...baseProps} />);

    expect(continueButton()).toBeDisabled();
    expect(
      screen.getByText('Selecteer eerst het aantal personen waarvoor u wilt boeken.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Meer Volwassenen' }));
    expect(continueButton()).toBeDisabled();
    expect(screen.getByText(/Aantal personen komt niet overeen met uw keuze/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Meer 2 Persoonskamer' }));
    expect(continueButton()).toBeEnabled();
  });

  it('fires step_1_completed and opens the details step on continue', async () => {
    render(<DemoTravelsBookingPage {...baseProps} />);

    await completeStepOne();

    expect(trackEvent).toHaveBeenCalledWith('step_1_completed', {
      totalTravelers: 1,
      totalSelectedSpots: 1,
    });
    expect(screen.getByRole('heading', { name: 'Gegevens hoofdboeker' })).toBeInTheDocument();
  });

  it('fires interaction_payment_method with the chosen method', async () => {
    render(<DemoTravelsBookingPage {...baseProps} />);
    await completeStepOne();

    await userEvent.click(screen.getByRole('radio', { name: 'Contant betalen op kantoor' }));

    expect(trackEvent).toHaveBeenCalledWith('interaction_payment_method', { method: 'cash' });
  });

  it('blocks Boeken until the terms are accepted, then creates the booking', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ booking: { id: 'booking-1' } }))
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s1' }));
    render(<DemoTravelsBookingPage {...baseProps} />);
    await completeStepOne();
    await fillMainBooker();

    await userEvent.click(screen.getByRole('button', { name: 'Boeken' }));
    expect(screen.getByText('U moet akkoord gaan met de algemene voorwaarden')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();

    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik ga akkoord met de algemene voorwaarden.' }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'Boeken' }));

    await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s1'));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/booking/create');
    // #694: the submitted (pre-selected) method travels with purchase_attempt.
    expect(trackEvent).toHaveBeenCalledWith('purchase_attempt', { method: 'ideal' });
  });

  it('shows the sold-out notice and no way to continue', () => {
    render(<DemoTravelsBookingPage {...baseProps} isSoldOut />);

    expect(screen.getByRole('status')).toHaveTextContent('Deze reis is volgeboekt.');
    expect(screen.queryByRole('button', { name: 'Meer Volwassenen' })).toBeNull();
    expect(continueButton()).toBeDisabled();
  });

  it('constructs useBookingAnalytics once per render of the single tree', async () => {
    let commits = 0;
    render(
      <Profiler id="checkout" onRender={() => (commits += 1)}>
        <DemoTravelsBookingPage {...baseProps} />
      </Profiler>,
    );

    await waitFor(() => expect(commits).toBeGreaterThan(0));
    expect(useBookingAnalyticsMock).toHaveBeenCalledTimes(commits);
    expect(useBookingAnalyticsMock).toHaveBeenLastCalledWith('trip-1', {
      tripSlug: 'umrah-december',
      tripName: 'Umrah december',
      bookingTotal: 0,
    });
  });
});
