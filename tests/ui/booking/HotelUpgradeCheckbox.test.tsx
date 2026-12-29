import { useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type ExtraPersons, stepExtraSelection } from '@/lib/booking-extras/extra-limits';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import { DEFAULT_PERSON_TYPES } from '@/lib/types/person-type';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';
import CelebrityHolidaysHadjExtras from '@/components/booking/templates/CelebrityHolidaysHadjExtras';
import DemoTravelsSelectionSections from '@/components/booking/templates-demo-travels/DemoTravelsSelectionSections';

import { intlWrapper } from '../../stubs/intl-wrapper';

import { extraLookup } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import ExtrasSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/ExtrasSection';

// Card #811: the hotel upgrade is a checkbox for the whole booking in every extras view.
// 2 adults + 1 child with a bed + 1 baby without one: 3 persons with a bed.
const THREE_BEDS = 3;
const family: ExtraPersons = { all: 4, withBed: THREE_BEDS };
const noBed: ExtraPersons = { all: 1, withBed: 0 };
const UPGRADE = 'extra-0-Upgrade';
const BAGGAGE = 'extra-1-Koffer';

const extras = [
  {
    name: 'Upgrade',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
    price_per_person: 600,
  },
  { name: 'Koffer', category: 'baggage', price_per_person: 50 },
];

const updates = vi.fn();

beforeEach(() => updates.mockClear());

interface StatefulProps {
  persons: ExtraPersons;
  children: (props: {
    selectedExtras: Record<string, number>;
    updateExtra: (key: string, delta: number) => void;
  }) => React.ReactElement;
}

// The page's own handler: the real step function decides the quantity.
function Stateful({ persons, children }: StatefulProps) {
  const [selectedExtras, setSelectedExtras] = useState<Record<string, number>>({});
  const updateExtra = (key: string, delta: number) => {
    updates(key, delta);
    setSelectedExtras((selected) =>
      stepExtraSelection(selected, { key, delta, findExtra: extraLookup(extras), persons }),
    );
  };
  return children({ selectedExtras, updateExtra });
}

// A person of each kind, so that the Demo Travel page counts the same persons with a bed.
function travelersOf(persons: ExtraPersons): Record<string, number> {
  return { Volwassenen: persons.withBed, "Baby's": persons.all - persons.withBed };
}

interface ViewCase {
  name: string;
  render: (persons: ExtraPersons, isSoldOut: boolean) => React.ReactElement;
  /** What the checkbox says once it is selected. */
  onLabel: string;
  /** The standard pages translate the label; the white-label pages keep their Dutch. */
  translatesLabel: boolean;
  /** The Demo Travel page shows a sold-out notice instead of the extras. */
  hidesExtrasWhenSoldOut: boolean;
  otherExtraPlus: () => HTMLElement;
}

const views: ViewCase[] = [
  {
    name: 'standard desktop',
    render: (persons, isSoldOut) => (
      <Stateful persons={persons}>
        {(props) => (
          <ExtrasSection {...props} extras={extras} persons={persons} isVolgeboekt={isSoldOut} />
        )}
      </Stateful>
    ),
    onLabel: 'Geselecteerd',
    translatesLabel: true,
    hidesExtrasWhenSoldOut: false,
    otherExtraPlus: () => screen.getAllByRole('button')[0],
  },
  {
    name: 'standard mobile',
    render: (persons, isSoldOut) => (
      <Stateful persons={persons}>
        {(props) => (
          <MobileExtrasStep
            {...props}
            extras={extras}
            persons={persons}
            isSoldOut={isSoldOut}
            backgroundColor="#fff"
            buttonColor={null}
          />
        )}
      </Stateful>
    ),
    onLabel: 'Geselecteerd',
    translatesLabel: true,
    hidesExtrasWhenSoldOut: false,
    otherExtraPlus: () => screen.getAllByRole('button')[0],
  },
  {
    name: 'Celebrity Hajj',
    render: (persons, isSoldOut) => (
      <Stateful persons={persons}>
        {(props) => (
          <CelebrityHolidaysHadjExtras
            {...props}
            extras={extras}
            persons={persons}
            isSoldOut={isSoldOut}
          />
        )}
      </Stateful>
    ),
    onLabel: 'Geselecteerd',
    translatesLabel: false,
    hidesExtrasWhenSoldOut: false,
    otherExtraPlus: () => screen.getByRole('button', { name: 'Verhogen' }),
  },
  {
    name: 'Demo Travel',
    render: (persons, isSoldOut) => (
      <Stateful persons={persons}>
        {(props) => (
          <DemoTravelsSelectionSections
            {...props}
            extras={extras}
            personTypes={DEFAULT_PERSON_TYPES}
            travelers={travelersOf(persons)}
            roomtypes={[]}
            selectedRooms={{}}
            isSoldOut={isSoldOut}
            updateTraveler={vi.fn()}
            handleRoomChange={vi.fn()}
            trackEvent={vi.fn(async () => {})}
          />
        )}
      </Stateful>
    ),
    // Card #812: the upgrade switch says "Geselecteerd" once it is on, as the other views do.
    onLabel: 'Geselecteerd',
    translatesLabel: false,
    hidesExtrasWhenSoldOut: true,
    otherExtraPlus: () => screen.getAllByRole('button', { name: 'Meer' }).at(-1) as HTMLElement,
  },
];

async function renderIn(locale: EnabledLocale, ui: React.ReactElement) {
  return render(ui, { wrapper: await intlWrapper(locale) });
}

describe.each(views)('hotel upgrade on the $name view', (view) => {
  it('is a checkbox instead of a counter, with the price per person', async () => {
    await renderIn('nl', view.render(family, false));

    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByText('Selecteer')).toBeInTheDocument();
    expect(screen.getAllByText(/^(Per persoon|p\.p\.)$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/600/)).toBeInTheDocument();
  });

  it('says who gets it and has no maximum hint', async () => {
    await renderIn('nl', view.render(family, false));

    expect(
      screen.getByText('Geldt voor alle personen met een bed in deze boeking.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Maximum bereikt/)).not.toBeInTheDocument();
  });

  it('is selected for every person with a bed and unselected again', async () => {
    const user = userEvent.setup();
    await renderIn('nl', view.render(family, false));

    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('checkbox')).toBeChecked();
    expect(screen.getByText(view.onLabel)).toBeInTheDocument();
    expect(updates).toHaveBeenLastCalledWith(UPGRADE, THREE_BEDS);
    expect(screen.queryByText(/Maximum bereikt/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByText('Selecteer')).toBeInTheDocument();
    expect(updates).toHaveBeenLastCalledWith(UPGRADE, -THREE_BEDS);
  });

  it('is disabled without a person with a bed', async () => {
    await renderIn('nl', view.render(noBed, false));

    expect(screen.getByRole('checkbox')).toBeDisabled();
  });

  it('cannot be selected when the trip is sold out', async () => {
    await renderIn('nl', view.render(family, true));

    if (view.hidesExtrasWhenSoldOut) {
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    } else {
      expect(screen.getByRole('checkbox')).toBeDisabled();
    }
  });

  it('keeps the counter of another extra', async () => {
    const user = userEvent.setup();
    await renderIn('nl', view.render(family, false));

    await user.click(view.otherExtraPlus());

    expect(updates).toHaveBeenCalledWith(BAGGAGE, 1);
    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it.each([
    ['en', 'Applies to everyone with a bed in this booking.'],
    ['ar', 'ينطبق على جميع الأشخاص الذين لديهم سرير في هذا الحجز.'],
  ] as const)('says who gets it in %s', async (locale, sentence) => {
    await renderIn(locale, view.render(family, false));

    expect(screen.getByText(sentence)).toBeInTheDocument();
  });
});

describe.each(views.filter((view) => view.translatesLabel))(
  'hotel upgrade labels on the $name view',
  (view) => {
    it.each([
      ['en', 'Select', 'Selected'],
      ['ar', 'اختر', 'تم الاختيار'],
    ] as const)('are worded in %s', async (locale, off, on) => {
      const user = userEvent.setup();
      await renderIn(locale, view.render(family, false));

      expect(screen.getByText(off)).toBeInTheDocument();
      await user.click(screen.getByRole('checkbox'));
      expect(screen.getByText(on)).toBeInTheDocument();
    });

    it('names the extra for a screen reader', async () => {
      await renderIn('nl', view.render(family, false));

      expect(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' })).toBeInTheDocument();
    });
  },
);
