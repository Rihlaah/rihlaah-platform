import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { isolateAsLeftToRight, isolateLeftToRight, isolateSignedAmount } from '@/lib/i18n/bidi';
import { formatCurrency } from '@/lib/i18n/format';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';

import { intlWrapper } from '../../stubs/intl-wrapper';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ valid: false })),
}));

// Card #703: in Arabic the booking summary showed the trip dates year first ("2027/01/13"),
// a room type that starts with a digit reversed ("persoons-2") and the discount as
// "€ 0.00 -". Each is one left-to-right run now. Dutch and English stay as they were.

const [ADULT] = DEFAULT_PERSON_TYPES;
const ROOM_TYPE = '2-persoons';
const DISCOUNT = 25;

async function renderSummary(locale: 'nl' | 'en' | 'ar', bookingStep: 1 | 2) {
  const props = {
    tripName: 'Umrah januari 2027',
    startDate: '2027-01-13',
    endDate: '2027-01-23',
    durationDays: 11,
    personTypes: [ADULT],
    travelers: { Volwassenen: 2 },
    roomtypes: [{ id: 'double', room_type: ROOM_TYPE, price_per_person: 1500, places: 2 }],
    selectedRooms: { double: 1 },
    extras: [],
    selectedExtras: {},
    depositEnabled: false,
    depositPercentage: null,
    totalTravelers: 2,
    totalBookedPlaces: 2,
    totalSelectedSpots: 2,
    bookingStep,
    setBookingStep: vi.fn(),
    paymentRegulation: 'full' as const,
    setPaymentRegulation: vi.fn(),
    tripId: 'trip-1',
    organizationId: 'org-1',
    discountCodeId: 'code-1',
    discountAmount: DISCOUNT,
    setDiscountCodeId: vi.fn(),
    setDiscountAmount: vi.fn(),
  };
  const { container } = render(<BookingSummary {...props} />, {
    wrapper: await intlWrapper(locale),
  });
  return container.textContent ?? '';
}

describe('the booking summary in Arabic', () => {
  it('writes the trip dates as one left-to-right run', async () => {
    const text = await renderSummary('ar', 1);

    expect(text).toContain(isolateAsLeftToRight('13/01/2027', 'ar'));
    expect(text).toContain(isolateAsLeftToRight('23/01/2027', 'ar'));
  });

  it('isolates the name of a room type and keeps the colon outside', async () => {
    const text = await renderSummary('ar', 1);

    expect(text).toContain(`${isolateLeftToRight(ROOM_TYPE, 'ar')}:`);
  });

  it('isolates the room type inside a price line of the overview', async () => {
    const text = await renderSummary('ar', 2);

    expect(text).toContain(` - ${isolateLeftToRight(ROOM_TYPE, 'ar')}`);
  });

  it('writes the discount with its sign as one left-to-right run', async () => {
    const text = await renderSummary('ar', 1);

    expect(text).toContain(isolateSignedAmount('- ', formatCurrency(DISCOUNT, 'ar'), 'ar'));
  });
});

describe.each(['nl', 'en'] as const)('the booking summary in %s', (locale) => {
  it('shows the dates, the room type and the discount as before', async () => {
    const text = await renderSummary(locale, 1);

    expect(text).toContain(locale === 'nl' ? '13-01-2027' : '13/01/2027');
    expect(text).toContain(`${ROOM_TYPE}:`);
    expect(text).toContain(`- ${formatCurrency(DISCOUNT, locale)}`);
    expect(text).not.toMatch(/[⁦-⁩]/u);
  });
});
