import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import UpgradeSwitches from '@/components/organizer/booking-amendment/UpgradeSwitches';

import { intlWrapper } from '../../../stubs/intl-wrapper';
import {
  context,
  options,
  person,
  run,
} from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';

// Card #812: the checkbox row of a hotel upgrade in the "Extra's" step.

const upgrade = (code: string, hotelId: string) => ({
  code,
  name: `Upgrade ${hotelId}`,
  price_type: 'per_person',
  unit_price: 600,
  max_per_person: 1,
  upgrade: { hotel_id: hotelId, hotel_name: hotelId, standard_hotel_id: 'voco', city: 'Mekka' },
});
const yusuf = person(1, ['Yusuf', 'Amrani'], { type: 'main' });
const aisha = person(2, ['Aisha', 'Amrani']);
const noor = person(3, ['Noor', 'Amrani'], { room_places: 0, person_type_label: "Baby's" });

function baseWith(persons: Array<ReturnType<typeof person>>) {
  return { ...options({ persons }), extras: [upgrade('UP', 'address'), upgrade('UP2', 'pullman')] };
}

async function renderRow(persons: Array<ReturnType<typeof person>>, locale: EnabledLocale = 'nl') {
  const dispatch = vi.fn();
  const base = baseWith(persons);
  render(<UpgradeSwitches state={run()} context={context(base)} dispatch={dispatch} />, {
    wrapper: await intlWrapper(locale),
  });
  return { dispatch, user: userEvent.setup() };
}

describe('the upgrade checkboxes', () => {
  it('shows a checkbox per upgrade hotel, with the persons with a bed and the total', async () => {
    await renderRow([yusuf, aisha, noor]);

    expect(screen.getAllByRole('checkbox')).toHaveLength(2);
    expect(screen.getByTestId('amendment-upgrade-UP')).toHaveTextContent(
      /€.*600.*per persoon × 2 personen met een bed = €.*1\.200/,
    );
  });

  it('is disabled when nobody has a bed', async () => {
    await renderRow([noor]);

    for (const checkbox of screen.getAllByRole('checkbox')) {
      expect(checkbox).toBeDisabled();
    }
  });

  it('switches the other upgrade hotel of the same stay off when one is switched on', async () => {
    const { dispatch, user } = await renderRow([yusuf, aisha]);

    await user.click(screen.getByRole('checkbox', { name: /Upgrade address/ }));

    expect(dispatch).toHaveBeenCalledWith({ type: 'setUpgrade', code: 'UP', on: true });
    expect(dispatch).toHaveBeenCalledWith({ type: 'setUpgrade', code: 'UP2', on: false });
  });

  it.each([
    ['en', /per person × 2 persons with a bed/],
    ['ar', /للشخص × شخصان لديهما سرير/],
  ] as const)('is worded in %s', async (locale, sentence) => {
    await renderRow([yusuf, aisha], locale);

    expect(screen.getByTestId('amendment-upgrade-UP')).toHaveTextContent(sentence);
  });
});
