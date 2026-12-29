import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlRenderers } from '../../stubs/intl-render';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

const { render } = intlRenderers();

vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ valid: false })),
}));

// Card #811: 2 adults, 1 child with a bed and 1 baby; the upgrade is 600 per person.
const THREE_BEDS = 3;
const UPGRADE_EXTRA = {
  name: 'Upgrade',
  category: 'hotel_upgrade',
  trip_accommodation_id: 'address',
  price_per_person: 600,
};

function renderSummary(bookingStep: 1 | 2) {
  return render(
    <BookingSummary
      tripName="Umrah"
      startDate="2037-11-12"
      endDate="2037-11-21"
      durationDays={10}
      personTypes={DEFAULT_PERSON_TYPES}
      travelers={{ Volwassenen: 2, Kinderen: 1, "Baby's": 1 }}
      roomtypes={[
        { id: 'double', room_type: '2-persoons', price_per_person: 1000, places: 2 },
        { id: 'single', room_type: '1-persoons', price_per_person: 1000, places: 1 },
      ]}
      selectedRooms={{ double: 1, single: 1 }}
      extras={[UPGRADE_EXTRA]}
      selectedExtras={{ 'extra-0-Upgrade': THREE_BEDS }}
      depositEnabled={false}
      depositPercentage={0}
      totalTravelers={THREE_BEDS}
      totalBookedPlaces={THREE_BEDS}
      totalSelectedSpots={THREE_BEDS}
      bookingStep={bookingStep}
      setBookingStep={vi.fn()}
      paymentRegulation="full"
      setPaymentRegulation={vi.fn()}
      tripId="trip-1"
      organizationId="org-1"
      discountCodeId={null}
      discountAmount={0}
      setDiscountCodeId={vi.fn()}
      setDiscountAmount={vi.fn()}
    />,
  );
}

describe('the upgrade in the order summary (card #811)', () => {
  it('shows the persons with a bed on the first step', () => {
    renderSummary(1);

    expect(screen.getByText('Upgrade').closest('div')).toHaveTextContent('Upgrade:3');
  });

  it('shows the persons with a bed and the total of the upgrade on the invoice', () => {
    renderSummary(2);

    const line = screen.getByText(/Upgrade/, { selector: 'div' }).parentElement;
    expect(line).toHaveTextContent('3');
    expect(line).toHaveTextContent('€ 1.800,00');
  });
});
