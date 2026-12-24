import { readFileSync } from 'node:fs';

import { render as renderBare, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import MobileTimeline from '@/components/booking/MobileTimeline';
import CelebrityHolidaysHadjOrderPanel from '@/components/booking/templates/CelebrityHolidaysHadjOrderPanel';
import CelebrityHolidaysHadjSummary from '@/components/booking/templates/CelebrityHolidaysHadjSummary';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ReactElement } from 'react';

import BookingSummary from '@/app/(public)/book/[orgSlug]/[tripSlug]/BookingSummary';

// A hotel upgrade carries the hotel in its name, so the name of an extra can be long. A customer
// has to read all of it: it wraps and is never cut off.

vi.mock('@/lib/actions/validate-discount', () => ({ validateDiscountCode: vi.fn() }));

const NAME = 'Upgrade The Address Jabal Omar Makkah Hotel';
const extras = [{ name: NAME, category: 'hotel_upgrade', price_per_person: 150 }];
const selectedExtras = { [`extra-0-${NAME}`]: 2 };
const shared = { extras, selectedExtras, updateExtra: vi.fn() };
const persons = { all: 2, withBed: 2 };

const wrapper = await intlWrapper('nl');
const render = (element: ReactElement) => renderBare(element, { wrapper });

const CUTS_TEXT = /(^| )(truncate|text-ellipsis|whitespace-nowrap|line-clamp-\d+)( |$)/;

/** The classes on the element or around it that would cut its text off. */
function cuttingClasses(element: HTMLElement): string[] {
  const found: string[] = [];
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (CUTS_TEXT.test(node.getAttribute('class') ?? '')) {
      found.push(node.getAttribute('class') as string);
    }
  }
  return found;
}

describe('a long extra name on the default mobile booking page', () => {
  it('wraps instead of being cut off', () => {
    render(
      <MobileExtrasStep
        {...shared}
        persons={persons}
        isSoldOut={false}
        backgroundColor="#fff"
        buttonColor={null}
      />,
    );

    const name = screen.getByText(NAME);
    expect(cuttingClasses(name)).toEqual([]);
    expect(name.parentElement).toHaveClass('break-words');
  });
});

const selection = {
  tripName: 'Umrah',
  personTypes: DEFAULT_PERSON_TYPES,
  travelers: { Volwassenen: 2 },
  roomtypes: [],
  selectedRooms: {},
  extras,
  selectedExtras,
  depositEnabled: false,
  depositPercentage: null,
  paymentRegulation: 'full' as const,
  discountAmount: 0,
};

describe('a long extra name on the Celebrity Hajj order card', () => {
  it('makes its row taller instead of running into the next row', () => {
    render(<CelebrityHolidaysHadjOrderPanel {...selection} />);

    const row = screen.getByText(`${NAME}:`).parentElement as HTMLElement;
    expect(row).toHaveClass('min-h-[22px]', 'gap-3');
    expect(row).not.toHaveClass('h-[22px]');
    // a text value such as the payment option must still be able to wrap
    expect(row.lastElementChild).not.toHaveClass('shrink-0');
  });
});

const summary = {
  ...selection,
  startDate: '2027-03-01',
  endDate: '2027-03-10',
  durationDays: 10,
  totalTravelers: 2,
  totalBookedPlaces: 2,
  totalSelectedSpots: 2,
  bookingStep: 1 as const,
  setBookingStep: vi.fn(),
  setPaymentRegulation: vi.fn(),
  isSoldOut: false,
};

const summaries: Array<[string, ReactElement, string]> = [
  ['Celebrity Hajj', <CelebrityHolidaysHadjSummary key="chh" {...summary} />, NAME],
  [
    'default',
    <BookingSummary
      key="default"
      {...summary}
      tripId="t"
      organizationId="o"
      discountCodeId={null}
      setDiscountCodeId={vi.fn()}
      setDiscountAmount={vi.fn()}
    />,
    NAME,
  ],
];

describe.each(summaries)('a long extra name in the %s summary', (_name, element, label) => {
  it('wraps and stays apart from its quantity', () => {
    render(element);

    const name = screen.getByText((_, node) => node?.textContent?.replace(/:$/, '') === label, {
      selector: 'span',
    });
    expect(cuttingClasses(name)).toEqual([]);
    expect(name.parentElement).toHaveClass('gap-3');
  });
});

// jsdom does not lay out, so the two rules that keep the Demo Travel tile readable are read
// from its stylesheet.
describe('a long extra name on the Demo Travel option tile', () => {
  const css = readFileSync(
    'src/components/booking/templates-demo-travels/demo-travel-site.css',
    'utf8',
  );

  it('breaks a long word instead of running under the stepper', () => {
    expect(css).toMatch(/\.option__title \{[^}]*overflow-wrap: anywhere;/);
  });

  it('puts the stepper under the name on a screen narrower than 360px', () => {
    const narrow = css.split('@media (max-width: 359px)')[1] ?? '';
    expect(narrow).toMatch(/grid-template-areas:\s*'info'\s*'price'\s*'control';/);
  });
});

describe('a long upgrade hotel on the mobile timeline', () => {
  const stay = {
    hotel_name: 'VOCO',
    city: 'Mekka',
    check_in_date: '2027-03-01',
    check_out_date: '2027-03-02',
  };
  const train = {
    route_name: 'Medina - Mekka trein',
    transport_type: 'trein',
    transport_date: '2027-03-01',
  };
  /** The top of the positioned block around a text, in pixels. */
  const topOf = (text: RegExp) =>
    (screen.getByText(text).closest('.absolute') as HTMLElement).style.top;
  const renderStay = (
    accommodation: Record<string, string>,
    transport: Array<Record<string, string>> = [],
  ) =>
    render(
      <MobileTimeline
        trip={{ start_date: '2027-03-01', end_date: '2027-03-02' }}
        days={[new Date('2027-03-01')]}
        flights={[]}
        accommodations={[accommodation]}
        transport={transport}
        activities={[]}
        buttonColor={null}
      />,
    );

  it('is named in full, on a stay block that grows', () => {
    renderStay({ ...stay, upgrade_hotel_name: 'Address Jabal Omar Makkah Hotel' });

    const hint = screen.getByText(/Upgrade mogelijk: .*Makkah Hotel/);
    expect(cuttingClasses(hint)).toEqual([]);
    expect(hint).toHaveClass('max-w-full', 'break-words');
    expect(screen.getByText('VOCO').closest('.absolute')).toHaveClass('h-auto', 'min-h-20');
  });

  it('leaves the block of a stay without upgrade hotel as it was', () => {
    renderStay(stay);

    expect(screen.getByText('VOCO').closest('.absolute')).toHaveClass('h-20');
  });

  it('moves the transport of that day down, so it does not cover a grown one-night stay', () => {
    renderStay({ ...stay, upgrade_hotel_name: 'Address Jabal Omar Makkah Hotel' }, [train]);

    expect(topOf(/trein/i)).toBe('280px');
  });

  it('keeps the transport where it was when no stay grows', () => {
    renderStay(stay, [train]);

    expect(topOf(/trein/i)).toBe('224px');
  });
});
