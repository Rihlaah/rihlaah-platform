import { Profiler } from 'react';

import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlRenderers } from '../../../stubs/intl-render';

import type { CustomCheckoutTemplateProps } from '@/components/booking/templates/TemplateRegistry';

const { render } = intlRenderers();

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
const validateDiscountCodeMock = vi.fn();
vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: (...args: unknown[]) => validateDiscountCodeMock(...args),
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

// fireEvent.change instead of userEvent.type: same onChange handlers, but
// typing ~60 characters key by key outruns the 5s timeout under full-suite load.
const MAIN_BOOKER_FIELDS: Array<[label: string, value: string]> = [
  ['Voornaam', 'Yusuf'],
  ['Achternaam', 'Demo'],
  ['Adres', 'Damrak 1'],
  ['Postcode', '1012 LG'],
  ['Stad', 'Amsterdam'],
  ['Land', 'Nederland'],
  ['Geboortedatum', '1990-01-01'],
  ['Telefoon', '0612345678'],
  ['E-mailadres', 'yusuf@example.test'],
];

async function fillMainBooker() {
  await userEvent.click(screen.getByRole('radio', { name: 'De heer' }));
  for (const [label, value] of MAIN_BOOKER_FIELDS) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}

function jsonResponse(body: unknown): Response {
  return {
    ok: true,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  } as Response;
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

  it('shows a persistent Dutch error with a retry when the checkout fails (card #319)', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ booking: { id: 'booking-1' } }))
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: () => Promise.resolve({ error: 'Internal server error' }),
        text: () => Promise.resolve(JSON.stringify({ error: 'Internal server error' })),
      } as Response)
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s2' }));
    render(<DemoTravelsBookingPage {...baseProps} />);
    await completeStepOne();
    await fillMainBooker();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik ga akkoord met de algemene voorwaarden.' }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Boeken' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Het starten van de betaling is mislukt');
    expect(alert).not.toHaveTextContent('Internal server error');
    expect(screen.getByRole('button', { name: 'Boeken' })).toBeEnabled();

    await userEvent.click(screen.getByRole('button', { name: 'Opnieuw proberen' }));

    await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s2'));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('asks to confirm a changed total before booking again (card #297, PRICE_CHANGED)', async () => {
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: () => Promise.resolve({ code: 'PRICE_CHANGED', error: 'x', new_total_cents: 250000 }),
        text: () =>
          Promise.resolve(
            JSON.stringify({ code: 'PRICE_CHANGED', error: 'x', new_total_cents: 250000 }),
          ),
      } as Response)
      .mockResolvedValueOnce(jsonResponse({ booking: { id: 'booking-1' } }))
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s3' }));
    render(<DemoTravelsBookingPage {...baseProps} />);
    await completeStepOne();
    await fillMainBooker();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik ga akkoord met de algemene voorwaarden.' }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Boeken' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'De prijs van deze reis is gewijzigd. Het nieuwe totaal is € 2.500,00. ' +
        'Controleer uw boeking en bevestig opnieuw.',
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).expected_total_cents).toBe(239500);

    const [confirmButton] = screen.getAllByRole('button', { name: 'Bevestigen en betalen' });
    await userEvent.click(confirmButton);

    await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s3'));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).expected_total_cents).toBe(250000);
  });

  it('drops a refused code and books the new total after confirmation (card #297)', async () => {
    validateDiscountCodeMock.mockResolvedValue({
      success: true,
      discountAmount: 100,
      codeId: 'dc-1',
      message: 'Korting toegepast: -€ 100,00',
    });
    fetchMock
      .mockResolvedValueOnce({
        ok: false,
        status: 409,
        json: () =>
          Promise.resolve({
            code: 'DISCOUNT_EXHAUSTED',
            error: 'Deze kortingscode is niet meer beschikbaar.',
            new_total_cents: 239500,
            discount_code: 'ZOMER',
          }),
      } as Response)
      .mockResolvedValueOnce(jsonResponse({ booking: { id: 'booking-1' } }))
      .mockResolvedValueOnce(jsonResponse({ url: 'https://checkout.stripe.test/s4' }));
    render(<DemoTravelsBookingPage {...baseProps} />);
    await userEvent.click(screen.getByRole('button', { name: 'Meer Volwassenen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Meer 2 Persoonskamer' }));
    await userEvent.click(screen.getByRole('button', { name: 'Heb je een kortingscode?' }));
    fireEvent.change(screen.getByLabelText('Kortingscode'), { target: { value: 'ZOMER' } });
    await userEvent.click(screen.getByRole('button', { name: 'Pas toe' }));
    await screen.findByText('Korting toegepast: -€ 100,00');
    await userEvent.click(continueButton());
    await fillMainBooker();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik ga akkoord met de algemene voorwaarden.' }),
    );

    await userEvent.click(screen.getByRole('button', { name: 'Boeken' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      'Kortingscode ZOMER is niet meer geldig. Het nieuwe totaal is € 2.395,00.',
    );
    const firstBody = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(firstBody).toMatchObject({ discount_code_id: 'dc-1', expected_total_cents: 229500 });
    expect(firstBody).not.toHaveProperty('discount_amount');

    const [confirmButton] = screen.getAllByRole('button', { name: 'Bevestigen en betalen' });
    await userEvent.click(confirmButton);

    await waitFor(() => expect(window.location.href).toBe('https://checkout.stripe.test/s4'));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({
      discount_code_id: null,
      expected_total_cents: 239500,
    });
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
      tripStartDate: '2026-12-20',
      fromPrice: 2395,
    });
  });
});
