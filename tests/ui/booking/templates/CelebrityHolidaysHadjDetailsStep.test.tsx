import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import CelebrityHolidaysHadjConfirmBlock from '@/components/booking/templates/CelebrityHolidaysHadjConfirmBlock';
import CelebrityHolidaysHadjOrderPanel, {
  type CelebrityHolidaysHadjOrderPanelProps,
} from '@/components/booking/templates/CelebrityHolidaysHadjOrderPanel';
import CelebrityHolidaysHadjPayment, {
  type CelebrityHolidaysHadjPaymentProps,
} from '@/components/booking/templates/CelebrityHolidaysHadjPayment';

/**
 * Trello #225-#227: the details step of the CelebrityHolidaysHadj template mirrors the
 * reference checkout -- a "Je boeking" order review, a payment card without
 * a consent checkbox, and the dashed confirmation statement.
 */
const orderProps: CelebrityHolidaysHadjOrderPanelProps = {
  tripName: 'Umrah September 2026',
  personTypes: [
    {
      name: 'Volwassenen',
      active: true,
      sortOrder: 1,
      price_rule: { kind: 'none' },
      room_places: 1,
    },
    { name: 'Kinderen', active: true, sortOrder: 2, price_rule: { kind: 'none' }, room_places: 1 },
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

// Card #240 §8 worked example (same as CelebrityHolidaysHadjSummaryPricing.test.tsx):
// 2 Volwassen (none), 1 Kind met bed (discount 125), 1 Kinderen zonder bed
// (fixed 1375), 1 Baby (fixed 350); rooms 2-persoons x2 @1925 + 1-persoons
// x1 @2675 -> gross Subtotaal 8250, person discount 125, Totaal 8125.
const personDiscountOrderProps: CelebrityHolidaysHadjOrderPanelProps = {
  tripName: 'Umrah November 2037',
  personTypes: [
    { name: 'Volwassen', active: true, sortOrder: 1, price_rule: { kind: 'none' }, room_places: 1 },
    {
      name: 'Kinderen zonder bed',
      active: true,
      sortOrder: 2,
      price_rule: { kind: 'fixed', amount: 1375 },
      room_places: 0,
    },
    {
      name: 'Kind met bed',
      active: true,
      sortOrder: 3,
      price_rule: { kind: 'discount', amount: 125 },
      room_places: 1,
    },
    {
      name: 'Baby',
      active: true,
      sortOrder: 4,
      price_rule: { kind: 'fixed', amount: 350 },
      room_places: 0,
    },
  ],
  travelers: { Volwassen: 2, 'Kind met bed': 1, 'Kinderen zonder bed': 1, Baby: 1 },
  roomtypes: [
    { id: 'double', room_type: '2-persoons', price_per_person: 1925 },
    { id: 'single', room_type: '1-persoons', price_per_person: 2675 },
  ],
  selectedRooms: { double: 2, single: 1 },
  extras: [],
  selectedExtras: {},
  depositEnabled: false,
  depositPercentage: null,
  paymentRegulation: 'full',
  discountAmount: 0,
};

function rowValue(label: string): string {
  return screen.getByText(label).nextElementSibling?.textContent ?? '';
}

describe('CelebrityHolidaysHadjOrderPanel ("Je boeking")', () => {
  it('lists only the selected persons, rooms and extras with the traveler count', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...orderProps} />);

    expect(rowValue('Volwassenen:')).toBe('2');
    expect(screen.queryByText('Kinderen:')).toBeNull();
    expect(rowValue('Aantal reizigers:')).toBe('2');
    expect(rowValue('2 persoonskamer:')).toBe('2');
    expect(screen.queryByText('1 persoonskamer:')).toBeNull();
    expect(rowValue('Diner:')).toBe('1');
  });

  it('prints the payment option and the amount due in the reference notation', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...orderProps} />);

    expect(rowValue('Betaaloptie:')).toBe('Volledig betalen');
    expect(rowValue('Totaal te betalen:')).toBe('€4150.00');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 4.150,00');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 4.150,00');
    expect(screen.queryByText('Korting:')).toBeNull();
    expect(screen.queryByText('Korting')).toBeNull();
  });

  it('shows the deposit option with the full price, the deposit and the remaining amount', () => {
    render(
      <CelebrityHolidaysHadjOrderPanel
        {...orderProps}
        paymentRegulation="deposit"
        discountAmount={150}
      />,
    );

    expect(rowValue('Betaaloptie:')).toBe('Aanbetaling (25%)');
    expect(rowValue('Korting:')).toBe('€150');
    expect(rowValue('Totaal te betalen:')).toBe('€4000.00');
    expect(rowValue('Aanbetaling 25%:')).toBe('€1000.00');
    expect(rowValue('Resterend bedrag:')).toBe('€3000.00');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 1.000,00');
    expect(screen.queryByText('Korting')).toBeNull();
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 1.000,00');
  });

  // Trello #241 (review round 2): the discount belongs in the rows only, and
  // the totals box prints what is charged now -- the deposit on a deposit
  // booking (25% of €2675 - €200 = €618,75) as both Subtotaal and Totaal.
  it('prints the deposit due now as Subtotaal and Totaal, with the discount in the rows', () => {
    render(
      <CelebrityHolidaysHadjOrderPanel
        {...orderProps}
        travelers={{ Volwassenen: 1, Kinderen: 0 }}
        selectedRooms={{ single: 1, double: 0 }}
        selectedExtras={{}}
        paymentRegulation="deposit"
        discountAmount={200}
      />,
    );

    expect(rowValue('Korting:')).toBe('€200');
    expect(rowValue('Totaal te betalen:')).toBe('€2475.00');
    expect(rowValue('Aanbetaling 25%:')).toBe('€618.75');
    expect(rowValue('Resterend bedrag:')).toBe('€1856.25');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 618,75');
    expect(screen.queryByText('Korting')).toBeNull();
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 618,75');
  });

  it('hides the deposit rows when paying in full', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...orderProps} />);

    expect(screen.queryByText('Aanbetaling 25%:')).toBeNull();
    expect(screen.queryByText('Resterend bedrag:')).toBeNull();
  });

  // Trello #241 follow-up: the reference checkout lists the person-type
  // discount as its own "Korting:" row (after the extras, before the payment
  // option, printed as "€125") and the box is already net of it.
  it('lists the person-type discount as a Korting row and nets it out of the box', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...personDiscountOrderProps} />);

    expect(rowValue('Korting:')).toBe('€125');
    expect(screen.getByText('Korting:').parentElement?.nextElementSibling?.textContent).toContain(
      'Betaaloptie:',
    );
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 8.125,00');
    expect(screen.queryByText('Korting')).toBeNull();
    expect(screen.queryByText(/: \d+ ×/)).not.toBeInTheDocument();
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 8.125,00');
    expect(rowValue('Totaal te betalen:')).toBe('€8125.00');
  });

  it('adds the promo code to the Korting row instead of the totals box', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...personDiscountOrderProps} discountAmount={100} />);

    expect(rowValue('Korting:')).toBe('€225');
    expect(screen.queryByText('Korting')).toBeNull();
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 8.025,00');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 8.025,00');
    expect(rowValue('Totaal te betalen:')).toBe('€8025.00');
  });

  it('takes the deposit from the total net of both discounts', () => {
    render(
      <CelebrityHolidaysHadjOrderPanel
        {...personDiscountOrderProps}
        depositEnabled
        depositPercentage={25}
        paymentRegulation="deposit"
        discountAmount={100}
      />,
    );

    expect(rowValue('Aanbetaling 25%:')).toBe('€2006.25');
    expect(rowValue('Resterend bedrag:')).toBe('€6018.75');
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 2.006,25');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 2.006,25');
  });

  it('lists a promo-only discount as the Korting row', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...orderProps} discountAmount={150} />);

    expect(rowValue('Korting:')).toBe('€150');
    expect(screen.queryByText('Korting')).toBeNull();
    expect(screen.getByText('Subtotaal').nextElementSibling?.textContent).toBe('€ 4.000,00');
    expect(screen.getByText('Totaal').nextElementSibling?.textContent).toBe('€ 4.000,00');
  });
});

function paymentProps(
  overrides: Partial<CelebrityHolidaysHadjPaymentProps> = {},
): CelebrityHolidaysHadjPaymentProps {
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

describe('CelebrityHolidaysHadjPayment', () => {
  it('pre-selects the first enabled method and treats the shown statement as consent', () => {
    const props = paymentProps();
    const { unmount } = render(<CelebrityHolidaysHadjPayment {...props} />);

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
    render(<CelebrityHolidaysHadjPayment {...props} />);

    await userEvent.click(screen.getByRole('radio', { name: /Bancontact/ }));

    expect(props.setPaymentProvider).toHaveBeenCalledWith('bancontact');
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_payment_method', {
      method: 'bancontact',
    });
  });

  it('places the order through the given handler', async () => {
    const props = paymentProps({ paymentProvider: 'ideal' });
    render(<CelebrityHolidaysHadjPayment {...props} />);

    await userEvent.click(screen.getByRole('button', { name: 'Boeking plaatsen' }));

    expect(props.onBook).toHaveBeenCalledTimes(1);
  });
});

describe('CelebrityHolidaysHadjPayment logos', () => {
  it('shows the vector logos of the reference and none for paying in cash', () => {
    render(
      <CelebrityHolidaysHadjPayment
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

describe('CelebrityHolidaysHadjConfirmBlock', () => {
  it('names the organisation in the consent statement', () => {
    render(<CelebrityHolidaysHadjConfirmBlock companyName="Demo Travel" />);

    expect(
      screen.getByText(
        'Ik ga akkoord met de algemene voorwaarden en het privacybeleid van Demo Travel.',
      ),
    ).toBeInTheDocument();
  });
});
