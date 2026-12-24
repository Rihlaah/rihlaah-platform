import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import CelebrityHolidaysHadjExtras from '@/components/booking/templates/CelebrityHolidaysHadjExtras';
import DemoTravelsSelectionSections from '@/components/booking/templates-demo-travels/DemoTravelsSelectionSections';

import type * as NextIntl from 'next-intl';

import ExtrasSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/ExtrasSection';

vi.mock('next-intl', async (importOriginal) => ({
  ...(await importOriginal<typeof NextIntl>()),
  useLocale: () => 'nl',
  useTranslations: () => (key: string) => key,
}));

const extras = [{ name: 'Diner', category: 'dinner', price_per_person: 10 }];
const selectedExtras = { 'extra-0-Diner': 2 };
const shared = { extras, selectedExtras, updateExtra: vi.fn() };

// The plus button is the only enabled-or-disabled increment control of each template.
const templates: Array<[string, (personCount: number) => React.ReactElement, () => HTMLElement]> = [
  [
    'default desktop',
    (personCount) => (
      <ExtrasSection {...shared} persons={{ all: personCount, withBed: personCount }} />
    ),
    () => screen.getAllByRole('button')[0],
  ],
  [
    'default mobile',
    (personCount) => (
      <MobileExtrasStep
        {...shared}
        persons={{ all: personCount, withBed: personCount }}
        isSoldOut={false}
        backgroundColor="#fff"
        buttonColor={null}
      />
    ),
    () => screen.getByRole('button', { name: 'more' }),
  ],
  [
    'Celebrity Hajj',
    (personCount) => (
      <CelebrityHolidaysHadjExtras
        {...shared}
        persons={{ all: personCount, withBed: personCount }}
        isSoldOut={false}
      />
    ),
    () => screen.getByRole('button', { name: 'Verhogen' }),
  ],
  [
    'Demo Travel',
    (personCount) => (
      <DemoTravelsSelectionSections
        {...shared}
        personTypes={[]}
        travelers={{ Volwassenen: personCount }}
        roomtypes={[]}
        selectedRooms={{}}
        isSoldOut={false}
        updateTraveler={vi.fn()}
        handleRoomChange={vi.fn()}
        trackEvent={vi.fn(async () => {})}
      />
    ),
    () => screen.getByRole('button', { name: 'Meer' }),
  ],
];

describe.each(templates)('%s extras plus button (card #795)', (_name, renderAt, plus) => {
  it('is disabled at max x persons', () => {
    render(renderAt(2));
    expect(plus()).toBeDisabled();
  });

  it('is enabled below the maximum', () => {
    render(renderAt(3));
    expect(plus()).toBeEnabled();
  });
});

const upgradeExtras = [
  {
    name: 'Upgrade',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
    price_per_person: 600,
  },
];
const family = { all: 3, withBed: 2 };

describe('the upgrade maximum (card #802)', () => {
  const upgrade = {
    extras: upgradeExtras,
    selectedExtras: { 'extra-0-Upgrade': 2 },
    updateExtra: vi.fn(),
  };

  it('has no counter and no maximum hint on the default desktop page', () => {
    render(<ExtrasSection {...upgrade} persons={family} />);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('checkbox')).toBeEnabled();
    expect(screen.queryByText('upgradeMaximum')).not.toBeInTheDocument();
  });

  it('has no counter and no maximum hint on the default mobile page', () => {
    render(
      <MobileExtrasStep
        {...upgrade}
        persons={family}
        isSoldOut={false}
        backgroundColor="#fff"
        buttonColor={null}
      />,
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toBeEnabled();
    expect(screen.queryByText('upgradeMaximumShort')).not.toBeInTheDocument();
  });

  it('says so on the Celebrity Hajj page', () => {
    render(<CelebrityHolidaysHadjExtras {...upgrade} persons={family} isSoldOut={false} />);
    expect(screen.getByText('upgradeMaximum')).toBeInTheDocument();
  });

  it('says so on the Demo Travel page', () => {
    render(
      <DemoTravelsSelectionSections
        {...upgrade}
        personTypes={DEFAULT_PERSON_TYPES}
        travelers={{ Volwassenen: 2, "Baby's": 1 }}
        roomtypes={[]}
        selectedRooms={{}}
        isSoldOut={false}
        updateTraveler={vi.fn()}
        handleRoomChange={vi.fn()}
        trackEvent={vi.fn(async () => {})}
      />,
    );
    expect(screen.getByText('upgradeMaximum')).toBeInTheDocument();
  });

  it('says nothing below the maximum or for another extra', () => {
    render(<ExtrasSection {...upgrade} persons={{ all: 3, withBed: 3 }} />);
    render(<ExtrasSection {...shared} persons={{ all: 2, withBed: 2 }} />);
    expect(screen.queryByText('upgradeMaximum')).not.toBeInTheDocument();
  });
});
