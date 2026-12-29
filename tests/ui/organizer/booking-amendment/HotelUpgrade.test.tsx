import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  baggage,
  options,
  person,
} from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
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

// Cards #804 and #812: the hotel upgrade in the "Boeking wijzigen" wizard is one checkbox for the
// whole booking.

const yusuf = person(1, ['Yusuf', 'Amrani'], { type: 'main', assigned_hotel_ids: ['voco'] });
const aisha = person(2, ['Aisha', 'Amrani']);
const noor = person(3, ['Noor', 'Amrani'], { room_places: 0, person_type_label: "Baby's" });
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

const heldBy = (owner: { booking_pilgrim_id: string }) => ({
  booking_pilgrim_id: owner.booking_pilgrim_id,
  extra_code: 'UP',
  name: UPGRADE.name,
  price_type: 'per_person',
  quantity: 1,
  amount: 600,
});

function withUpgrade(persons = [yusuf, noor], holders: Array<{ booking_pilgrim_id: string }> = []) {
  const base = options({ persons });
  return {
    ...base,
    extras: [UPGRADE],
    extras_held: holders.map(heldBy),
  } satisfies AmendmentOptions;
}

function start(base: AmendmentOptions, targetOptions?: AmendmentOptions) {
  const api = {
    options: base,
    targetOptions,
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({ status: 200, body: {} }),
    calls: [] as Array<{ url: string; method: string; body: unknown }>,
  };
  installFakeApi(api);
  return { user: renderWizard().user, api };
}

type User = ReturnType<typeof start>['user'];

async function goToExtras(user: User) {
  await screen.findByTestId('amendment-step-trip');
  for (const step of ['persons', 'rooms', 'extras']) {
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await screen.findByTestId(`amendment-step-${step}`);
  }
}

function lastPreviewBody(api: ReturnType<typeof start>['api']) {
  const previews = api.calls.filter((call) => call.url.endsWith('/amendments/preview'));
  return previews.at(-1)?.body as { extras_changes: unknown[] };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hotel upgrade in the amendment wizard', () => {
  it('is one checkbox with the price per person, the persons with a bed and the total', async () => {
    const { user } = start(withUpgrade());
    await goToExtras(user);

    const checkbox = screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ });
    expect(checkbox).not.toBeChecked();
    expect(checkbox).toBeEnabled();
    expect(screen.getByTestId('amendment-upgrade-UP')).toHaveTextContent(
      /€.*600.*per persoon × 1 persoon met een bed = €.*600/,
    );
    expect(screen.queryByRole('button', { name: /verhogen/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('extras-matrix-scroll')).not.toBeInTheDocument();
  });

  it('counts the persons with a bed only, and sends the upgrade per person', async () => {
    const adults = [yusuf, aisha, person(4, ['Omar', 'Amrani']), noor];
    const { user, api } = start(withUpgrade(adults));
    await goToExtras(user);

    expect(screen.getByTestId('amendment-upgrade-UP')).toHaveTextContent(
      /€.*600.*per persoon × 3 personen met een bed = €.*1\.800/,
    );
    await user.click(screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ }));
    for (const step of ['discount', 'overview']) {
      await user.click(screen.getByRole('button', { name: 'Volgende' }));
      await screen.findByTestId(`amendment-step-${step}`);
    }

    await waitFor(() =>
      expect(lastPreviewBody(api)?.extras_changes).toEqual(
        [yusuf, aisha, adults[2]].map((owner) => ({
          booking_pilgrim_id: owner.booking_pilgrim_id,
          extra_code: 'UP',
          quantity: 1,
        })),
      ),
    );
  });

  it('blocks the person without a bed, explains it and names the released room', async () => {
    const { user } = start(withUpgrade());
    await goToExtras(user);

    expect(screen.getByTestId('amendment-upgrade-roomless')).toHaveTextContent(
      'Noor Amrani heeft geen bed en kan geen hotelupgrade krijgen.',
    );
    await user.click(screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ }));

    expect(screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ })).toBeChecked();
    expect(screen.getByTestId('amendment-upgrade-release')).toHaveTextContent(
      'De kamer van Yusuf Amrani in Mekka wordt vrijgemaakt.',
    );
  });

  it('switches the upgrade off for everyone and warns about the released rooms', async () => {
    const { user, api } = start(withUpgrade([yusuf, aisha, noor], [yusuf, aisha]));
    await goToExtras(user);

    const checkbox = screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ });
    expect(checkbox).toBeChecked();
    await user.click(checkbox);
    for (const step of ['discount', 'overview']) {
      await user.click(screen.getByRole('button', { name: 'Volgende' }));
      await screen.findByTestId(`amendment-step-${step}`);
    }

    await waitFor(() =>
      expect(lastPreviewBody(api)?.extras_changes).toEqual(
        [yusuf, aisha].map((owner) => ({
          booking_pilgrim_id: owner.booking_pilgrim_id,
          extra_code: 'UP',
          quantity: 0,
        })),
      ),
    );
  });

  it('keeps the matrix of the other extras, without a row for the upgrade', async () => {
    const base = withUpgrade([yusuf, noor]);
    const { user } = start({
      ...base,
      extras: [...options({ persons: [yusuf, noor] }).extras.slice(0, 1), UPGRADE],
    });
    await goToExtras(user);

    const matrix = screen.getByTestId('extras-matrix-scroll');
    expect(within(matrix).getByText('Extra bagage 23 kg')).toBeInTheDocument();
    expect(within(matrix).queryByText(UPGRADE.name)).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: /Hotel-upgrade The Address/ })).toBeInTheDocument();
  });

  it('does not offer to link the upgrade of a removed person, only their other extras', async () => {
    const base = withUpgrade([yusuf, aisha], [yusuf, aisha]);
    const { user } = start({
      ...base,
      extras: [...options({ persons: [yusuf] }).extras.slice(0, 1), UPGRADE],
      extras_held: [...base.extras_held, baggage(aisha.booking_pilgrim_id, 1)],
    });
    await screen.findByTestId('amendment-step-trip');
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await screen.findByTestId('amendment-step-persons');
    await user.click(screen.getByRole('button', { name: 'Verwijderen Aisha Amrani' }));
    for (const step of ['rooms', 'extras']) {
      await user.click(screen.getByRole('button', { name: 'Volgende' }));
      await screen.findByTestId(`amendment-step-${step}`);
    }

    const choice = screen.getByTestId(`amendment-removed-extras-${aisha.booking_pilgrim_id}`);
    expect(choice).toHaveTextContent('1× Extra bagage 23 kg');
    expect(choice).not.toHaveTextContent('Hotel-upgrade');
  });

  it('warns that the upgrade lapses for the whole booking on a trip without it', async () => {
    const base = withUpgrade([yusuf, aisha, noor], [yusuf, aisha]);
    const { user } = start(base, { ...options({ persons: [yusuf, aisha, noor] }), extras: [] });
    await screen.findByTestId('amendment-step-trip');

    await user.selectOptions(screen.getByRole('combobox'), base.trips[0].id);

    const dialog = await screen.findByTestId('amendment-upgrade-dropped');
    expect(dialog).toHaveTextContent('heeft geen upgradehotel in Mekka');
    expect(dialog).toHaveTextContent(
      /vervalt voor de hele boeking en de prijs daalt met €.*1\.200/,
    );
    await user.click(within(dialog).getByRole('button', { name: 'Doorgaan zonder upgrade' }));

    expect(await screen.findByTestId('amendment-step-persons')).toBeInTheDocument();
  });
});
