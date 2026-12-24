import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { options, person } from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
import { installFakeApi, previewFixture, renderWizard } from './amendment-wizard-harness';

import type { AmendmentOptions } from '@/lib/services/booking/amendment/amendment-options';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => '00000000-0000-4000-8000-000000000003',
}));

// Card #804: the hotel upgrade in the "Boeking wijzigen" wizard.

const yusuf = person(1, ['Yusuf', 'Amrani'], { type: 'main', assigned_hotel_ids: ['voco'] });
const noor = person(2, ['Noor', 'Amrani'], { room_places: 0, person_type_label: "Baby's" });
const UPGRADE = {
  code: 'UP',
  name: 'Hotel-upgrade The Address',
  price_type: 'per_person',
  unit_price: 600,
  max_per_person: 1,
  upgrade: {
    hotel_id: 'address',
    hotel_name: 'The Address',
    standard_hotel_id: 'voco',
    city: 'Mekka',
  },
};

function withUpgrade(held: boolean): AmendmentOptions {
  const base = options({ persons: [yusuf, noor] });
  return {
    ...base,
    extras: [UPGRADE],
    extras_held: held
      ? [
          {
            booking_pilgrim_id: yusuf.booking_pilgrim_id,
            extra_code: 'UP',
            name: UPGRADE.name,
            price_type: 'per_person',
            quantity: 1,
            amount: 600,
          },
        ]
      : [],
  };
}

function start(base: AmendmentOptions, targetOptions?: AmendmentOptions) {
  installFakeApi({
    options: base,
    targetOptions,
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({ status: 200, body: {} }),
    calls: [],
  });
  return renderWizard().user;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hotel upgrade in the amendment wizard', () => {
  it('blocks the person without a bed, explains it and names the released room', async () => {
    const user = start(withUpgrade(false));
    await screen.findByTestId('amendment-step-trip');
    for (const step of ['persons', 'rooms', 'extras']) {
      await user.click(screen.getByRole('button', { name: 'Volgende' }));
      await screen.findByTestId(`amendment-step-${step}`);
    }

    expect(screen.getByRole('button', { name: /voor Noor.*verhogen/ })).toBeDisabled();
    expect(screen.getByText(/€.*600.*p\.p\. · max\. 1/)).toBeInTheDocument();
    expect(screen.getByTestId('amendment-upgrade-roomless')).toHaveTextContent(
      'Noor Amrani heeft geen bed en kan geen hotelupgrade krijgen.',
    );
    await user.click(screen.getByRole('button', { name: /voor Yusuf.*verhogen/ }));

    expect(screen.getByTestId('amendment-upgrade-release')).toHaveTextContent(
      'De kamer van Yusuf Amrani in Mekka wordt vrijgemaakt.',
    );
  });

  it('warns that the upgrade lapses on a trip without it', async () => {
    const base = withUpgrade(true);
    const user = start(base, { ...options({ persons: [yusuf, noor] }), extras: [] });
    await screen.findByTestId('amendment-step-trip');

    await user.selectOptions(screen.getByRole('combobox'), base.trips[0].id);

    const dialog = await screen.findByTestId('amendment-upgrade-dropped');
    expect(dialog).toHaveTextContent('heeft geen upgradehotel in Mekka');
    expect(dialog).toHaveTextContent(/Yusuf Amrani vervalt en de prijs daalt met €.*600/);
    await user.click(within(dialog).getByRole('button', { name: 'Doorgaan zonder upgrade' }));

    expect(await screen.findByTestId('amendment-step-persons')).toBeInTheDocument();
  });
});
