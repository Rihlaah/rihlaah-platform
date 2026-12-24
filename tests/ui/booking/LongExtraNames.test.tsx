import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import CelebrityHolidaysHadjOrderPanel from '@/components/booking/templates/CelebrityHolidaysHadjOrderPanel';

import type * as NextIntl from 'next-intl';

// A hotel upgrade carries the hotel in its name, so the name of an extra can be long. A customer
// has to read all of it: it wraps and is never cut off.

vi.mock('next-intl', async (importOriginal) => ({
  ...(await importOriginal<typeof NextIntl>()),
  useLocale: () => 'nl',
  useTranslations: () => (key: string) => key,
}));

const NAME = 'Upgrade The Address Jabal Omar Makkah Hotel';
const extras = [{ name: NAME, category: 'hotel_upgrade', price_per_person: 150 }];
const selectedExtras = { [`extra-0-${NAME}`]: 2 };
const shared = { extras, selectedExtras, updateExtra: vi.fn() };
const persons = { all: 2, withBed: 2 };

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
    expect(row.lastElementChild).toHaveClass('shrink-0');
  });
});
