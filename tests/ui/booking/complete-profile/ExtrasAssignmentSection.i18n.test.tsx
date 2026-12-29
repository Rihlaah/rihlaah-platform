import { useState } from 'react';

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  buildInitialQuantities,
  changeQuantity,
  describeAutoAssignedExtra,
} from '@/lib/booking-extras/extras-assignment';
import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { translatorFor } from '@/lib/i18n/server/translator';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import ExtrasAssignmentSection from '@/app/booking/complete-profile/ExtrasAssignmentSection';

// Card #703: the extras question in Dutch (as before), English and Arabic.

const SETTINGS = {
  primaryColor: '#000000',
  buttonColor: '#000000',
  backgroundColor: '#ffffff',
  headerBackgroundColor: '#000000',
  logoUrl: null,
  secondaryColor: '#ffffff',
};
const PILGRIMS = [
  { id: 'p1', name: 'Ali Jansen' },
  { id: 'p2', name: 'Sara Jansen' },
];
const DINER: BookedExtraAssignment = {
  extra_code: 'diner',
  extra_name: 'Diner',
  booked_quantity: 2,
  assigned_quantity: 0,
  assignments: [],
};
const BAGAGE: BookedExtraAssignment = {
  extra_code: 'bagage',
  extra_name: 'Extra bagage',
  booked_quantity: 2,
  assigned_quantity: 2,
  assignments: [],
};

function Harness({ pilgrims = PILGRIMS }: { pilgrims?: typeof PILGRIMS }) {
  const [quantities, setQuantities] = useState(buildInitialQuantities([DINER]));
  return (
    <ExtrasAssignmentSection
      manualExtras={[DINER]}
      automaticExtras={[BAGAGE]}
      pilgrims={pilgrims}
      quantities={quantities}
      settings={SETTINGS}
      onChange={(extraCode, pilgrimId, delta) =>
        setQuantities((previous) =>
          changeQuantity(previous, { extraCode, pilgrimId, delta, bookedQuantity: 2 }),
        )
      }
    />
  );
}

describe('extras question in Dutch', () => {
  it('keeps the old Dutch sentences word for word', async () => {
    render(<Harness />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByText('Wie krijgt welke extra?')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Geef per extra aan welke reizigers deze krijgen. Alle geboekte stuks moeten zijn toegewezen.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId('extra-remaining-diner').textContent).toBe(
      'Nog toe te wijzen: 2 (van 2 geboekt)',
    );
    expect(screen.getByLabelText('Meer: Diner voor Ali Jansen')).toBeInTheDocument();
    expect(screen.getByLabelText('Minder: Diner voor Ali Jansen')).toBeInTheDocument();
    expect(screen.getByTestId('extras-auto-assigned').textContent).toBe(
      'Extra bagage (2×) is automatisch toegewezen: één per persoon.',
    );
  });

  it('keeps the single-pilgrim sentence', async () => {
    render(<Harness pilgrims={[PILGRIMS[0]]} />, { wrapper: await intlWrapper('nl') });

    expect(screen.getByTestId('extras-auto-assigned').textContent).toBe(
      'Extra bagage (2×) is aan u toegewezen.',
    );
  });

  it('describeAutoAssignedExtra without a translator is still Dutch', () => {
    expect(describeAutoAssignedExtra(BAGAGE, 1).text).toBe(
      'Extra bagage (2×) is aan u toegewezen.',
    );
    expect(describeAutoAssignedExtra(BAGAGE, 2).text).toBe(
      'Extra bagage (2×) is automatisch toegewezen: één per persoon.',
    );
  });
});

describe.each(['en', 'ar'] as const)('extras question in %s', (locale: EnabledLocale) => {
  it('translates every sentence and keeps the counting working', async () => {
    const translate = await translatorFor(locale, 'public.completeProfile.extras');
    render(<Harness />, { wrapper: await intlWrapper(locale) });

    expect(screen.getByText(translate('title'))).toBeInTheDocument();
    expect(screen.getByText(translate('intro'))).toBeInTheDocument();
    expect(screen.getByTestId('extra-remaining-diner').textContent).toBe(
      `${translate('remaining', { remaining: 2 })} ${translate('ofBooked', { booked: 2 })}`,
    );

    const translateStepper = await translatorFor(locale, 'pilgrims.bookingExtras');
    const label = translateStepper('stepperLabel', {
      extra: isolateLeftToRight('Diner', locale),
      pilgrim: isolateLeftToRight('Ali Jansen', locale),
    });
    await userEvent.click(screen.getByLabelText(translateStepper('more', { label })));
    expect(screen.getByTestId('extra-remaining-diner').textContent).toContain(
      translate('remaining', { remaining: 1 }),
    );
    expect(screen.getByTestId('extras-auto-assigned').textContent).toBe(
      translate('autoAssignedEach', {
        name: isolateLeftToRight(BAGAGE.extra_name, locale),
        quantity: 2,
      }),
    );
  });

  it('words the single-pilgrim case with the same translator', async () => {
    const translate = await translatorFor(locale, 'public.completeProfile.extras');

    expect(describeAutoAssignedExtra(BAGAGE, 1, translate).text).toBe(
      translate('autoAssignedSingle', { name: 'Extra bagage', quantity: 2 }),
    );
  });
});
