import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import MobileBookingView from '@/components/booking/MobileBookingView';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #811: the mobile view keeps the upgrade for everyone with a bed when the travellers change.

vi.mock('@/app/actions/analytics', () => ({ logAnalyticsEvent: vi.fn(async () => {}) }));
vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ success: false, message: 'no', discountAmount: 0 })),
}));
vi.mock('next/navigation', () => ({
  useParams: () => ({ orgSlug: 'org', tripSlug: 'umrah' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const viewProps = {
  trip: { id: 'trip-1', trip_name: 'Umrah', start_date: '2027-03-01', end_date: '2027-03-10' },
  formattedStartDate: '1-3-2027',
  formattedEndDate: '10-3-2027',
  durationDays: 10,
  headerImageUrl: null,
  secondaryColor: '#f3f4f6',
  textColor: '#111827',
  backgroundColor: '#ffffff',
  buttonColor: '#16a34a',
  headerBackgroundColor: '#ffffff',
  minPrice: 1500,
  formattedPrice: '1.500',
  modalConfig: { text_field_1: 'Direct flight' },
  longInfo: null,
  faq: [],
  flights: [],
  accommodations: [],
  transport: [],
  activities: [],
  personTypes: DEFAULT_PERSON_TYPES,
  depositEnabled: false,
  depositPercentage: null,
  paymentProviders: { ideal: true },
  roomtypes: [],
  extras: [
    {
      name: 'Upgrade',
      category: 'hotel_upgrade',
      trip_accommodation_id: 'address',
      price_per_person: 600,
    },
  ],
  tripId: 'trip-1',
  tripSlug: 'umrah',
  organizationId: 'org-1',
};

const ADULT = 0;
const BABY = 2;

// The summary at the bottom of the first step names the quantity of the upgrade.
const upgradeInSummary = () => /Upgrade:(\d+)/.exec(document.body.textContent ?? '')?.[1];

async function renderView() {
  const user = userEvent.setup();
  render(<MobileBookingView {...viewProps} />, { wrapper: await intlWrapper('nl') });
  await act(async () => {});
  const more = (index: number) => screen.getAllByRole('button', { name: 'Meer' })[index];
  const less = (index: number) => screen.getAllByRole('button', { name: 'Minder' })[index];
  return { user, more, less };
}

describe('the upgrade on the mobile booking view (card #811)', () => {
  it('cannot be ticked without a person with a bed', async () => {
    await renderView();

    expect(screen.getByRole('checkbox')).toBeDisabled();
    expect(upgradeInSummary()).toBe('0');
  });

  it('follows the persons with a bed up and down, and ignores a baby', async () => {
    const { user, more, less } = await renderView();

    await user.click(more(ADULT));
    await user.click(screen.getByRole('checkbox'));
    expect(upgradeInSummary()).toBe('1');

    await user.click(more(ADULT));
    expect(upgradeInSummary()).toBe('2');

    await user.click(more(BABY));
    expect(upgradeInSummary()).toBe('2');

    await user.click(less(ADULT));
    expect(upgradeInSummary()).toBe('1');
  });

  it('stays off when persons are added while it is not ticked', async () => {
    const { user, more } = await renderView();

    await user.click(more(ADULT));
    await user.click(more(ADULT));

    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(upgradeInSummary()).toBe('0');
  });
});
