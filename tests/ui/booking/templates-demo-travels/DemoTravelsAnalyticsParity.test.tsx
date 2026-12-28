import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DemoTravelsSelectionSections, {
  type DemoTravelsSelectionProps,
} from '@/components/booking/templates-demo-travels/DemoTravelsSelectionSections';
import DemoTravelsSummary, {
  type DemoTravelsSummaryProps,
} from '@/components/booking/templates-demo-travels/DemoTravelsSummary';

import { stepperButton } from './stepper';

/**
 * Mirror of tests/ui/booking/templates/CelebrityHolidaysHadjAnalyticsParity.test.tsx for
 * the demotravel.nl template: each step-1 control fires the same internal
 * event type + metadata shape as the default booking page, so dashboard
 * funnels stay comparable whichever template an organization uses.
 */
const adult = {
  name: 'Volwassenen',
  active: true,
  sortOrder: 1,
  price_rule: { kind: 'none' as const },
  room_places: 1,
};

function selectionProps(overrides: Partial<DemoTravelsSelectionProps> = {}) {
  return {
    personTypes: [adult],
    travelers: { Volwassenen: 1 },
    roomtypes: [],
    selectedRooms: {},
    extras: [],
    selectedExtras: {},
    isSoldOut: false,
    updateTraveler: vi.fn(),
    handleRoomChange: vi.fn(),
    updateExtra: vi.fn(),
    trackEvent: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  } satisfies DemoTravelsSelectionProps;
}

describe('DemoTravels template analytics parity', () => {
  it('fires interaction_persons with {personType, delta} on a persons increment', async () => {
    const props = selectionProps();
    render(<DemoTravelsSelectionSections {...props} />);

    await userEvent.click(stepperButton('Volwassenen', 'Meer'));

    expect(props.updateTraveler).toHaveBeenCalledWith('Volwassenen', 1);
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_persons', {
      personType: 'Volwassenen',
      delta: 1,
    });
  });

  it('does not track a persons decrement', async () => {
    const props = selectionProps();
    render(<DemoTravelsSelectionSections {...props} />);

    await userEvent.click(stepperButton('Volwassenen', 'Minder'));

    expect(props.updateTraveler).toHaveBeenCalledWith('Volwassenen', -1);
    expect(props.trackEvent).not.toHaveBeenCalled();
  });

  it('fires interaction_rooms with {roomTypeCountId, roomType, delta} on a room increment', async () => {
    const props = selectionProps({
      roomtypes: [{ id: 'room-1', room_type: '2-persoons', price_per_person: 2595 }],
    });
    render(<DemoTravelsSelectionSections {...props} />);

    await userEvent.click(stepperButton('2 Persoonskamer', 'Meer'));

    expect(props.handleRoomChange).toHaveBeenCalledWith('room-1', 1);
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_rooms', {
      roomTypeCountId: 'room-1',
      roomType: '2-persoons',
      delta: 1,
    });
  });

  it('fires interaction_extras with {extraKey, delta} on a per-person extra increment', async () => {
    const props = selectionProps({
      extras: [{ id: 'extra-1', name: 'Ziyarah-tour Medina', price_per_person: 95 }],
    });
    render(<DemoTravelsSelectionSections {...props} />);

    await userEvent.click(stepperButton('Ziyarah-tour Medina', 'Meer'));

    expect(props.updateExtra).toHaveBeenCalledWith('extra-0-extra-1', 1);
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_extras', {
      extraKey: 'extra-0-extra-1',
      delta: 1,
    });
  });

  it('fires interaction_extras with {extraKey, delta} on a per-booking toggle', async () => {
    const props = selectionProps({
      extras: [{ id: 'extra-2', name: 'Babybed', price_per_person: 25, price_type: 'per_booking' }],
    });
    render(<DemoTravelsSelectionSections {...props} />);

    await userEvent.click(screen.getByRole('checkbox', { name: 'Selecteer Babybed' }));

    expect(props.updateExtra).toHaveBeenCalledWith('extra-0-extra-2', 1);
    expect(props.trackEvent).toHaveBeenCalledWith('interaction_extras', {
      extraKey: 'extra-0-extra-2',
      delta: 1,
    });
  });

  it('fires interaction_payment_schedule with {method} on the deposit/full choice', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const setPaymentRegulation = vi.fn();
    const summaryProps: DemoTravelsSummaryProps = {
      variant: 'page',
      trip: {
        tripName: 'Umrah december',
        startDate: '2026-12-20',
        endDate: '2026-12-29',
        durationDays: 10,
      },
      selection: {
        personTypes: [adult],
        travelers: { Volwassenen: 2 },
        roomtypes: [],
        selectedRooms: {},
        extras: [],
        selectedExtras: {},
      },
      pricing: { subTotal: 0, discountTotal: 0, total: 0, isPriced: false },
      payment: {
        depositEnabled: true,
        depositPercentage: 30,
        paymentRegulation: 'deposit',
        setPaymentRegulation,
      },
      bookingStep: 1,
      discount: null,
      continuation: { canContinue: true, hint: null, onContinue: vi.fn() },
      onEdit: vi.fn(),
      trackEvent,
    };
    render(<DemoTravelsSummary {...summaryProps} />);

    await userEvent.click(screen.getByRole('radio', { name: 'Volledig betalen' }));

    expect(setPaymentRegulation).toHaveBeenCalledWith('full');
    expect(trackEvent).toHaveBeenCalledWith('interaction_payment_schedule', { method: 'full' });
  });
});
