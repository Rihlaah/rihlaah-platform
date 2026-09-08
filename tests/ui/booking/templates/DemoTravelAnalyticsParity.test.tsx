import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import DemoTravelExtras from '@/components/booking/templates/DemoTravelExtras';
import DemoTravelPersons from '@/components/booking/templates/DemoTravelPersons';
import DemoTravelRooms from '@/components/booking/templates/DemoTravelRooms';
import DemoTravelSummary, {
  type DemoTravelSummaryProps,
} from '@/components/booking/templates/DemoTravelSummary';

// DemoTravelSummary applies discount codes through a server action. These
// tests never trigger that flow, but importing the component still pulls in
// the action module, so it gets a safe stub instead of a real server call.
vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(),
}));

/**
 * Card #185 audit: the DemoTravel checkout template silently dropped 4
 * analytics events the default booking page fires (interaction_persons,
 * interaction_rooms, interaction_extras, interaction_payment_schedule).
 * These tests drive each template component's real interaction handler and
 * assert trackEvent is called with the same event type + metadata shape the
 * default page components use, so dashboard funnels see identical data
 * regardless of which template an organization has selected.
 */
describe('DemoTravel template analytics parity', () => {
  it('fires interaction_persons with {personType, delta} on a persons increment', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const updateTraveler = vi.fn();

    render(
      <DemoTravelPersons
        personsConfig={[{ name: 'Volwassenen', active: true, sortOrder: 1 }]}
        travelers={{ Volwassenen: 1 }}
        updateTraveler={updateTraveler}
        isSoldOut={false}
        trackEvent={trackEvent}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Verhogen' }));

    expect(updateTraveler).toHaveBeenCalledWith('Volwassenen', 1);
    expect(trackEvent).toHaveBeenCalledWith('interaction_persons', {
      personType: 'Volwassenen',
      delta: 1,
    });
  });

  it('does not track interaction_persons on a decrement (matches default page)', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const updateTraveler = vi.fn();

    render(
      <DemoTravelPersons
        personsConfig={[{ name: 'Volwassenen', active: true, sortOrder: 1 }]}
        travelers={{ Volwassenen: 1 }}
        updateTraveler={updateTraveler}
        isSoldOut={false}
        trackEvent={trackEvent}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Verlagen' }));

    expect(updateTraveler).toHaveBeenCalledWith('Volwassenen', -1);
    expect(trackEvent).not.toHaveBeenCalled();
  });

  it('fires interaction_rooms with {roomTypeCountId, roomType, delta} on a room increment', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const handleRoomChange = vi.fn();

    render(
      <DemoTravelRooms
        roomtypes={[{ id: 'room-1', room_type: '2-persoonskamer', price_per_person: 500 }]}
        selectedRooms={{}}
        handleRoomChange={handleRoomChange}
        isSoldOut={false}
        trackEvent={trackEvent}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Verhogen' }));

    expect(handleRoomChange).toHaveBeenCalledWith('room-1', 1);
    expect(trackEvent).toHaveBeenCalledWith('interaction_rooms', {
      roomTypeCountId: 'room-1',
      roomType: '2-persoonskamer',
      delta: 1,
    });
  });

  it('fires interaction_extras with {extraKey, delta} on a stepper-based extra increment', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const updateExtra = vi.fn();

    render(
      <DemoTravelExtras
        extras={[{ id: 'extra-1', name: 'Reisverzekering', price_per_person: 25 }]}
        selectedExtras={{}}
        updateExtra={updateExtra}
        isSoldOut={false}
        trackEvent={trackEvent}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Verhogen' }));

    const expectedExtraKey = 'extra-0-extra-1';
    expect(updateExtra).toHaveBeenCalledWith(expectedExtraKey, 1);
    expect(trackEvent).toHaveBeenCalledWith('interaction_extras', {
      extraKey: expectedExtraKey,
      delta: 1,
    });
  });

  it('fires interaction_extras with {extraKey, delta} on a toggle-based extra select', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const updateExtra = vi.fn();

    render(
      <DemoTravelExtras
        extras={[{ id: 'extra-2', name: 'Late check-out', price_type: 'per_booking' }]}
        selectedExtras={{}}
        updateExtra={updateExtra}
        isSoldOut={false}
        trackEvent={trackEvent}
      />,
    );

    await userEvent.click(screen.getByRole('switch', { name: 'Selecteer' }));

    const expectedExtraKey = 'extra-0-extra-2';
    expect(updateExtra).toHaveBeenCalledWith(expectedExtraKey, 1);
    expect(trackEvent).toHaveBeenCalledWith('interaction_extras', {
      extraKey: expectedExtraKey,
      delta: 1,
    });
  });

  it('fires interaction_payment_schedule with {method} on the deposit/full toggle', async () => {
    const trackEvent = vi.fn().mockResolvedValue(undefined);
    const setPaymentRegulation = vi.fn();

    const summaryProps: DemoTravelSummaryProps = {
      tripName: 'Umrah Reis',
      startDate: '2026-10-01',
      endDate: '2026-10-10',
      durationDays: 9,
      personsConfig: [{ name: 'Volwassenen', active: true, sortOrder: 1 }],
      travelers: { Volwassenen: 2 },
      roomtypes: [],
      selectedRooms: {},
      extras: [],
      selectedExtras: {},
      depositEnabled: true,
      depositPercentage: 30,
      totalTravelers: 2,
      totalSelectedSpots: 2,
      bookingStep: 1,
      setBookingStep: vi.fn(),
      paymentRegulation: 'deposit',
      setPaymentRegulation,
      tripId: 'trip-1',
      organizationId: 'org-1',
      discountCodeId: null,
      discountAmount: 0,
      setDiscountCodeId: vi.fn(),
      setDiscountAmount: vi.fn(),
      isSoldOut: false,
      trackEvent,
    };

    render(<DemoTravelSummary {...summaryProps} />);

    await userEvent.click(screen.getByRole('switch', { name: 'Volledig betalen' }));

    expect(setPaymentRegulation).toHaveBeenCalledWith('full');
    expect(trackEvent).toHaveBeenCalledWith('interaction_payment_schedule', { method: 'full' });
  });
});
