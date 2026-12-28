import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import DesktopBookingView from '@/components/booking/DesktopBookingView';
import MobileBookingView from '@/components/booking/MobileBookingView';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #703: the whole default booking view (hero plus the booking tabs) in the
// three languages, and the proof that the analytics events a visitor causes are
// the same in every language: event names, metadata and the GA4/Meta mirror.

const analytics = vi.hoisted(() => ({
  logged: [] as unknown[],
  ga: [] as unknown[],
  meta: [] as unknown[],
}));

vi.mock('@/app/actions/analytics', () => ({
  logAnalyticsEvent: vi.fn(async (event: Record<string, unknown>) => {
    analytics.logged.push(event);
  }),
}));
vi.mock('@/lib/analytics/ga', () => ({
  trackGaEvent: (name: string, params: unknown) => analytics.ga.push({ name, params }),
}));
vi.mock('@/lib/analytics/meta', () => ({
  trackMetaEvent: (name: string, params: unknown) => analytics.meta.push({ name, params }),
}));
vi.mock('@/lib/actions/validate-discount', () => ({
  validateDiscountCode: vi.fn(async () => ({ success: false, message: 'no', discountAmount: 0 })),
}));
vi.mock('next/navigation', () => ({
  useParams: () => ({ orgSlug: 'org', tripSlug: 'umrah' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const viewProps = {
  trip: {
    id: 'trip-1',
    trip_name: 'Umrah Ramadan',
    start_date: '2027-03-01',
    end_date: '2027-03-10',
  },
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
  accommodations: [{ check_in_date: '2027-03-01', city: 'Makkah', hotel_name: 'Hilton' }],
  transport: [],
  activities: [],
  personTypes: DEFAULT_PERSON_TYPES,
  depositEnabled: false,
  depositPercentage: null,
  paymentProviders: { ideal: true },
  roomtypes: [
    { id: 'rt-1', room_type: 'Tweepersoonskamer', price_per_person: 1500, is_bookable: true },
  ],
  extras: [],
  tripId: 'trip-1',
  tripSlug: 'umrah',
  organizationId: 'org-1',
};

beforeEach(() => {
  analytics.logged.length = 0;
  analytics.ga.length = 0;
  analytics.meta.length = 0;
  window.sessionStorage.setItem('analytics_session_id', 'session-1');
});

describe('default booking view', () => {
  it('words the hero in English', async () => {
    render(<DesktopBookingView {...viewProps} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByText('1-3-2027 to 10-3-2027')).toBeInTheDocument();
    expect(screen.getByText('(10 days)')).toBeInTheDocument();
    expect(screen.getByText('from p.p.')).toBeInTheDocument();
    expect(screen.getByText('€1.500')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prices and booking' })).toBeInTheDocument();
    expect(screen.getByText('No image')).toBeInTheDocument();
  });

  it('words the hero in Arabic with the tabs and the sections', async () => {
    render(<DesktopBookingView {...viewProps} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByText('من 1-3-2027 إلى 10-3-2027')).toBeInTheDocument();
    expect(screen.getByText('ابتداء من (للشخص)')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'الأسعار والحجز' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1. عدد الأشخاص' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '2. اختيار الغرفة' })).toBeInTheDocument();
    expect(screen.getByText('لا توجد صورة')).toBeInTheDocument();
  });

  it('keeps the hero in Dutch for the Dutch catalog', async () => {
    render(<DesktopBookingView {...viewProps} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByText('1-3-2027 t/m 10-3-2027')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '1. Aantal personen' })).toBeInTheDocument();
  });
});

describe('mobile booking view', () => {
  it('words the first step in English', async () => {
    render(<MobileBookingView {...viewProps} />, { wrapper: await intlWrapper('en') });

    expect(screen.getByRole('heading', { name: '1. Number of people' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '2. Room selection' })).toBeInTheDocument();
  });

  it('words the first step in Arabic', async () => {
    render(<MobileBookingView {...viewProps} />, { wrapper: await intlWrapper('ar') });

    expect(screen.getByRole('heading', { name: '1. عدد الأشخاص' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '2. اختيار الغرفة' })).toBeInTheDocument();
  });
});

const MORE_LABEL: Record<EnabledLocale, string> = { nl: 'Meer', en: 'More', ar: 'زيادة' };
// The counter of the first person type is named after the shown text of the
// shipped default; the stored name ("Volwassenen") is what the events carry.
const PERSON_LABEL: Record<EnabledLocale, RegExp> = {
  nl: /Volwassen/,
  en: /Adults/,
  ar: /البالغون/,
};

type View = typeof DesktopBookingView;

// The "More" buttons of the mobile view: the persons come first, the room last.
function firstAndLast<Item>(items: Item[]): [Item, Item] {
  return [items[0], items[items.length - 1]];
}

// A visit, one person added and one room added: the events that follow.
async function recordedEventsIn(locale: EnabledLocale, View_: View = DesktopBookingView) {
  analytics.logged.length = 0;
  analytics.ga.length = 0;
  analytics.meta.length = 0;
  const user = userEvent.setup();
  const { unmount } = render(<View_ {...viewProps} />, { wrapper: await intlWrapper(locale) });
  await act(async () => {});
  const isMobile = View_ === MobileBookingView;
  const [personButton, roomButton] = isMobile
    ? firstAndLast(screen.getAllByRole('button', { name: MORE_LABEL[locale] }))
    : [
        screen.getAllByRole('button', { name: PERSON_LABEL[locale] })[0],
        screen.getAllByRole('button', { name: /Tweepersoonskamer/ })[0],
      ];
  await user.click(personButton);
  await user.click(roomButton);
  await act(async () => {});
  unmount();
  return { logged: [...analytics.logged], ga: [...analytics.ga], meta: [...analytics.meta] };
}

describe('analytics events', () => {
  it('records the visit and the interactions', async () => {
    const events = await recordedEventsIn('nl');

    expect(events.logged.map((event) => (event as { eventType: string }).eventType)).toEqual(
      expect.arrayContaining(['view_page', 'interaction_persons', 'interaction_rooms']),
    );
  });

  it.each(['en', 'ar'] as const)(
    'sends the same event names and payloads in %s as in Dutch',
    async (locale) => {
      const dutch = await recordedEventsIn('nl');
      const other = await recordedEventsIn(locale);

      expect(other.logged).toEqual(dutch.logged);
      expect(other.ga).toEqual(dutch.ga);
      expect(other.meta).toEqual(dutch.meta);
    },
  );

  it.each(['en', 'ar'] as const)(
    'sends the same events from the mobile view in %s as in Dutch',
    async (locale) => {
      const dutch = await recordedEventsIn('nl', MobileBookingView);
      const other = await recordedEventsIn(locale, MobileBookingView);

      expect(dutch.logged.map((event) => (event as { eventType: string }).eventType)).toEqual(
        expect.arrayContaining(['view_page', 'interaction_persons', 'interaction_rooms']),
      );
      expect(other.logged).toEqual(dutch.logged);
      expect(other.ga).toEqual(dutch.ga);
      expect(other.meta).toEqual(dutch.meta);
    },
  );
});
