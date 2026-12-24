import { useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type ExtraPersons, stepExtraSelection } from '@/lib/booking-extras/extra-limits';
import { type EnabledLocale } from '@/lib/i18n/locale-registry';
import MobileExtrasStep from '@/components/booking/MobileExtrasStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

import { extraLookup } from '@/app/(public)/book/[orgSlug]/[tripSlug]/bookingPriceUtils';
import ExtrasSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/ExtrasSection';

// Card #811: the hotel upgrade is a checkbox for the whole booking in every extras view.
// 2 adults + 1 child with a bed + 1 baby without one: 3 persons with a bed.
const THREE_BEDS = 3;
const family: ExtraPersons = { all: 4, withBed: THREE_BEDS };
const UPGRADE = 'extra-0-Upgrade';

const extras = [
  {
    name: 'Upgrade',
    category: 'hotel_upgrade',
    trip_accommodation_id: 'address',
    price_per_person: 600,
  },
  { name: 'Koffer', category: 'baggage', price_per_person: 50 },
];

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
  const updateExtra = (key: string, delta: number) =>
    setSelectedExtras((selected) =>
      stepExtraSelection(selected, { key, delta, findExtra: extraLookup(extras), persons }),
    );
  return children({ selectedExtras, updateExtra });
}

const views: Array<
  [string, (persons: ExtraPersons, isSoldOut: boolean) => React.ReactElement, boolean]
> = [
  [
    'standard desktop',
    (persons, isSoldOut) => (
      <Stateful persons={persons}>
        {(props) => (
          <ExtrasSection {...props} extras={extras} persons={persons} isVolgeboekt={isSoldOut} />
        )}
      </Stateful>
    ),
    true,
  ],
  [
    'standard mobile',
    (persons, isSoldOut) => (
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
    true,
  ],
];

async function renderIn(locale: EnabledLocale, ui: React.ReactElement) {
  return render(ui, { wrapper: await intlWrapper(locale) });
}

describe.each(views)('hotel upgrade on the %s view', (_name, view) => {
  it('is a checkbox instead of a counter, with the price per person', async () => {
    await renderIn('nl', view(family, false));

    expect(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' })).not.toBeChecked();
    expect(screen.getByText('Selecteer')).toBeInTheDocument();
    expect(screen.getAllByText(/^(Per persoon|p\.p\.)$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/€\s*600/)).toBeInTheDocument();
  });

  it('says who gets it and has no maximum hint', async () => {
    await renderIn('nl', view(family, false));

    expect(
      screen.getByText('Geldt voor alle personen met een bed in deze boeking.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Maximum bereikt/)).not.toBeInTheDocument();
  });

  it('is selected for every person with a bed and unselected again', async () => {
    const user = userEvent.setup();
    await renderIn('nl', view(family, false));
    const checkbox = screen.getByRole('checkbox', { name: 'Selecteer Upgrade' });

    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    expect(screen.getByText('Geselecteerd')).toBeInTheDocument();
    expect(screen.queryByText('Maximum bereikt', { exact: false })).not.toBeInTheDocument();

    await user.click(checkbox);
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText('Selecteer')).toBeInTheDocument();
  });

  it('is disabled without a person with a bed', async () => {
    await renderIn('nl', view({ all: 1, withBed: 0 }, false));

    expect(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' })).toBeDisabled();
  });

  it('is disabled when the trip is sold out', async () => {
    await renderIn('nl', view(family, true));

    expect(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' })).toBeDisabled();
  });

  it('keeps the counter for another extra', async () => {
    const user = userEvent.setup();
    await renderIn('nl', view(family, false));

    expect(screen.getAllByRole('checkbox')).toHaveLength(1);
    const buttons = screen.getAllByRole('button');
    expect(buttons.length).toBeGreaterThanOrEqual(2);
    await user.click(buttons[0]);
    expect(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' })).not.toBeChecked();
  });

  it.each([
    ['en', 'Select', 'Selected', 'Applies to everyone with a bed in this booking.'],
    ['ar', 'اختر', 'تم الاختيار', 'ينطبق على جميع الأشخاص الذين لديهم سرير في هذا الحجز.'],
  ] as const)('is worded in %s', async (locale, off, on, sentence) => {
    const user = userEvent.setup();
    await renderIn(locale, view(family, false));

    expect(screen.getByText(off)).toBeInTheDocument();
    expect(screen.getByText(sentence)).toBeInTheDocument();
    await user.click(screen.getAllByRole('checkbox')[0]);
    expect(screen.getByText(on)).toBeInTheDocument();
  });
});

describe('the upgrade on the page handler', () => {
  it('calls the page with the persons with a bed, not with one', async () => {
    const user = userEvent.setup();
    const updateExtra = vi.fn();
    await renderIn(
      'nl',
      <ExtrasSection
        extras={extras}
        selectedExtras={{}}
        updateExtra={updateExtra}
        persons={family}
      />,
    );

    await user.click(screen.getByRole('checkbox', { name: 'Selecteer Upgrade' }));

    expect(updateExtra).toHaveBeenCalledWith(UPGRADE, THREE_BEDS);
  });
});
