import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DemoTravelConfirmBlock from '@/components/booking/templates/DemoTravelConfirmBlock';
import DemoTravelOrderPanel, {
  type DemoTravelOrderPanelProps,
} from '@/components/booking/templates/DemoTravelOrderPanel';
import DemoTravelPayment, {
  type DemoTravelPaymentProps,
} from '@/components/booking/templates/DemoTravelPayment';

/**
 * Trello #225-#227: the details step of the DemoTravel template mirrors the
 * reference checkout -- a "Je boeking" order review, a payment card without
 * a consent checkbox, and the dashed confirmation statement.
 */
const orderProps: DemoTravelOrderPanelProps = {
  tripName: 'Umrah September 2026',
  personsConfig: [
    { name: 'Volwassenen', active: true, sortOrder: 1 },
    { name: 'Kinderen', active: true, sortOrder: 2 },
  ],
  travelers: { Volwassenen: 2, Kinderen: 0 },
  roomtypes: [
    { id: 'single', room_type: '1-persoons', price_per_person: 2675 },
    { id: 'double', room_type: '2-persoons', price_per_person: 1925 },
  ],
  selectedRooms: { single: 0, double: 2 },
  extras: [{ code: 'diner', name: 'Diner', price_per_person: 300 }],
  selectedExtras: { 'extra-0-diner': 1 },
  depositEnabled: true,
  depositPercentage: 25,
  paymentRegulation: 'full',
  discountAmount: 0,
};

function rowValue(label: string): string {
  return screen.getByText(label).nextElementSibling?.textContent ?? '';
}

describe('DemoTravelOrderPanel ("Je boeking")', () => {
  it('lists only the selected persons, rooms and extras with the traveler count', () => {
    render(<DemoTravelOrderPanel {...orderProps} />);

    expect(rowValue('Volwassenen:')).toBe('2');
    expect(screen.queryByText('Kinderen:')).toBeNull();
    expect(rowValue('Aantal reizigers:')).toBe('2');
    expect(rowValue('2 persoonskamer:')).toBe('2');
    expect(screen.queryByText('1 persoonskamer:')).toBeNull();
    expect(rowValue('Diner:')).toBe('1');
  });

  it('prints the payment option and the amount due in the reference notation', () => {
    render(<DemoTravelOrderPanel {...orderProps} />);

    expect(rowValue('Betaaloptie:')).toBe('Volledig betalen');
    expect(rowValue('Totaal te betalen:')).toBe('€4150.00');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 4.150,00');
    expect(screen.queryByText('Korting')).toBeNull();
  });

  it('shows the deposit option with the full price, the deposit and the remaining amount', () => {
    render(
      <DemoTravelOrderPanel {...orderProps} paymentRegulation="deposit" discountAmount={150} />,
    );

    expect(rowValue('Betaaloptie:')).toBe('Aanbetaling (25%)');
    expect(rowValue('Totaal te betalen:')).toBe('€4000.00');
    expect(rowValue('Aanbetaling 25%:')).toBe('€1000.00');
    expect(rowValue('Resterend bedrag:')).toBe('€3000.00');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 4.150,00');
    expect(screen.getByText('Korting').nextElementSibling?.textContent).toBe('-€ 150,00');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 4.000,00');
  });

  // Trello #241: with a deposit the totals box used to be scaled by the
  // deposit fraction (Subtotaal €668,75 / Korting €50 for a 25% deposit on
  // €2675 with a €200 code). It must show the full amounts, like the room
  // selection page, with the deposit as its own row.
  it('keeps the full subtotal, discount and total in the totals box with a deposit', () => {
    render(
      <DemoTravelOrderPanel
        {...orderProps}
        travelers={{ Volwassenen: 1, Kinderen: 0 }}
        selectedRooms={{ single: 1, double: 0 }}
        selectedExtras={{}}
        paymentRegulation="deposit"
        discountAmount={200}
      />,
    );

    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 2.675,00');
    expect(screen.getByText('Korting').nextElementSibling?.textContent).toBe('-€ 200,00');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 2.475,00');
    expect(rowValue('Totaal te betalen:')).toBe('€2475.00');
    expect(rowValue('Aanbetaling 25%:')).toBe('€618.75');
    expect(rowValue('Resterend bedrag:')).toBe('€1856.25');
  });

  it('hides the deposit rows when paying in full', () => {
    render(<DemoTravelOrderPanel {...orderProps} />);

    expect(screen.queryByText('Aanbetaling 25%:')).toBeNull();
    expect(screen.queryByText('Resterend bedrag:')).toBeNull();
  });
});

function paymentProps(overrides: Partial<DemoTravelPaymentProps> = {}): DemoTravelPaymentProps {
  return {
    paymentProviders: { ideal: true, bancontact: true },
    paymentProvider: '',
    setPaymentProvider: vi.fn(),
    setTermsAccepted: vi.fn(),
    isBooking: false,
    onBook: vi.fn(),
    trackEvent: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe('DemoTravelPayment', () => {
  it('pre-selects the first enabled method and treats the shown statement as consent', () => {
    const props = paymentProps();
    const { unmount } = render(<DemoTravelPayment {...props} />);

    expect(props.setPaymentProvider).toHaveBeenCalledWith('ideal');
    expect(props.setTermsAccepted).toHaveBeenCalledWith(true);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText('Betaalmethode')).toBeNull();
    expect(screen.getByRole('button', { name: 'Boeking plaatsen' })).toBeInTheDocument();

    unmount();
    expect(props.setTermsAccepted).toHaveBeenLastCalledWith(false);
  });

  it('tracks interaction_payment_method when the pilgrim picks another method', async () => {
    const props = paymentProps({ paymentProvider: 'ideal' });
    render(<DemoTravelPayment {...props} />);

    await userEvent.click(screen.getByRole('radio', { name: /Bancontact/ }));

    expect(props.setPaymentProvider).toHaveBeenCalledWith('bancontact');
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_payment_method', {
      method: 'bancontact',
    });
  });

  it('places the order through the given handler', async () => {
    const props = paymentProps({ paymentProvider: 'ideal' });
    render(<DemoTravelPayment {...props} />);

    await userEvent.click(screen.getByRole('button', { name: 'Boeking plaatsen' }));

    expect(props.onBook).toHaveBeenCalledTimes(1);
  });
});

describe('DemoTravelPayment logos', () => {
  it('shows the vector logos of the reference and none for paying in cash', () => {
    render(
      <DemoTravelPayment
        {...paymentProps({ paymentProviders: { ideal: true, bancontact: true, cash: true } })}
      />,
    );

    expect(screen.getByAltText('iDEAL').getAttribute('src')).toMatch(/payment-ideal\.svg$/);
    expect(screen.getByAltText('Bancontact').getAttribute('src')).toMatch(
      /payment-bancontact\.svg$/,
    );
    const cashRow = screen.getByLabelText('Contant betalen op kantoor.').closest('label');
    expect(cashRow?.querySelector('img')).toBeNull();
  });
});

describe('DemoTravelConfirmBlock', () => {
  it('names the organisation in the consent statement', () => {
    render(<DemoTravelConfirmBlock companyName="Demo Travel" />);

    expect(
      screen.getByText(
        'Ik ga akkoord met de algemene voorwaarden en het privacybeleid van Demo Travel.',
      ),
    ).toBeInTheDocument();
  });
});
