import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { DEFAULT_PERSON_TYPES, type PersonTypeConfig } from '@/lib/types/person-type';

import { intlWrapper } from '../../stubs/intl-wrapper';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ valid: false })),
}));

// Card #703: the booking summary shows the shipped default person types in the
// reader's language, in the traveller list, the price lines and the discount
// detail, and shows a type the organisation typed as typed. The stored name
// still keys the travelers, so the numbers do not move.

const [ADULT, CHILD, INFANT] = DEFAULT_PERSON_TYPES;
const CHILD_WITH_DISCOUNT: PersonTypeConfig = {
  ...CHILD,
  price_rule: { kind: 'discount', amount: 125 },
};
const TYPED_BY_ORGANISATION: PersonTypeConfig = {
  name: 'Jongeren',
  description: '12 t/m 17 jaar',
  label_singular: 'Jongere',
  category: 'adult',
  active: true,
  sortOrder: 4,
  price_rule: { kind: 'none' },
  room_places: 1,
};

type Locale = 'en' | 'ar';

async function renderSummary(locale: Locale, bookingStep: 1 | 2) {
  const props = {
    tripName: 'Umrah November 2037',
    startDate: '2037-11-12',
    endDate: '2037-11-21',
    durationDays: 10,
    personTypes: [ADULT, CHILD_WITH_DISCOUNT, INFANT, TYPED_BY_ORGANISATION],
    travelers: { Volwassenen: 1, Kinderen: 1, "Baby's": 1, Jongeren: 1 },
    roomtypes: [{ id: 'double', room_type: '2-persoons', price_per_person: 1500, places: 2 }],
    selectedRooms: { double: 3 },
    extras: [],
    selectedExtras: {},
    depositEnabled: false,
    depositPercentage: null,
    totalTravelers: 3,
    totalBookedPlaces: 3,
    totalSelectedSpots: 3,
    bookingStep,
    setBookingStep: vi.fn(),
    paymentRegulation: 'full' as const,
    setPaymentRegulation: vi.fn(),
    tripId: 'trip-1',
    organizationId: 'org-1',
    discountCodeId: null,
    discountAmount: 0,
    setDiscountCodeId: vi.fn(),
    setDiscountAmount: vi.fn(),
  };
  return render(<BookingSummary {...props} />, { wrapper: await intlWrapper(locale) });
}

const SHOWN = {
  en: { adults: 'Adults', children: 'Children', babies: 'Babies', child: 'Child', baby: 'Baby' },
  ar: { adults: 'البالغون', children: 'الأطفال', babies: 'الرضع', child: 'طفل', baby: 'رضيع' },
};

describe.each(['en', 'ar'] as const)('the booking summary in %s', (locale) => {
  const shown = SHOWN[locale];

  it('lists the travelers with the translated defaults and the typed type', async () => {
    await renderSummary(locale, 1);

    for (const name of [shown.adults, shown.children, shown.babies, 'Jongeren']) {
      expect(screen.getByText(`${name}:`)).toBeInTheDocument();
    }
    expect(screen.queryByText('Volwassenen:')).not.toBeInTheDocument();
  });

  it('names the price lines after the shown person type', async () => {
    await renderSummary(locale, 2);

    // The room type is isolated in Arabic, so "2-persoons" does not read "persoons-2".
    const room = isolateLeftToRight('2-persoons', locale);
    expect(screen.getByText(`${shown.adults} - ${room}`)).toBeInTheDocument();
    expect(screen.getByText(`${shown.children} - ${room}`)).toBeInTheDocument();
    expect(screen.getByText(`Jongeren - ${room}`)).toBeInTheDocument();
  });

  it('writes the place-less default and the discount detail with the shown singular', async () => {
    await renderSummary(locale, 2);

    expect(screen.getByText(new RegExp(`^\\u2068?${shown.baby}\\u2069? \\(`))).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`^\\u2068?${shown.child}\\u2069?: 1 ×`)),
    ).toBeInTheDocument();
  });
});
