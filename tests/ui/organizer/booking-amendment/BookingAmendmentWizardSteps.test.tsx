import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  baggage,
  options,
  person,
  ROOMS,
  TRIP2,
} from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
import {
  type FakeApi,
  installFakeApi,
  previewFixture,
  renderWizard,
} from './amendment-wizard-harness';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => '00000000-0000-4000-8000-000000000003',
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

function fakeApi(partial: Partial<FakeApi> & Pick<FakeApi, 'options'>): FakeApi {
  const api: FakeApi = {
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({ status: 200, body: { success: true, mail_sent: true } }),
    calls: [],
    ...partial,
  };
  installFakeApi(api);
  return api;
}

function lastPreviewBody(api: FakeApi) {
  const previews = api.calls.filter((call) => call.url.endsWith('/amendments/preview'));
  return previews.at(-1)?.body as Record<string, unknown>;
}

const next = { name: 'Volgende' };

describe('D3 — move the booking to another trip', () => {
  const hanan = person(30, ['Hanan', 'Belhaj'], {
    type: 'main',
    email: 'wd01@x.nl',
    room_type_count_id: ROOMS.t1.four,
  });
  const malika = person(32, ['Malika', 'Belhaj'], { room_type_count_id: ROOMS.t1.four });

  it('preselects the same room type on T2 and sends the chosen 2-persoonskamer', async () => {
    const target = {
      ...options({ persons: [hanan, malika], offerTrip: TRIP2 }),
      room_type_suggestions: [
        { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
        { booking_pilgrim_id: malika.booking_pilgrim_id, room_type_count_id: ROOMS.t2.four },
      ],
    };
    const api = fakeApi({ options: options({ persons: [hanan, malika] }), targetOptions: target });
    const { user } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    await user.selectOptions(screen.getByLabelText('Verplaatsen naar reis'), TRIP2);
    await waitFor(() => expect(screen.getByRole('button', next)).toBeEnabled());
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', next));
    await screen.findByTestId('amendment-step-rooms');
    expect(screen.getByLabelText('Hanan Belhaj')).toHaveValue(ROOMS.t2.four);
    await user.selectOptions(screen.getByLabelText('Hanan Belhaj'), ROOMS.t2.two);
    await user.selectOptions(screen.getByLabelText('Malika Belhaj'), ROOMS.t2.two);
    for (let step = 0; step < 3; step += 1) {
      await user.click(screen.getByRole('button', next));
    }
    await screen.findByTestId('amendment-step-overview');
    await waitFor(() =>
      expect(lastPreviewBody(api)).toMatchObject({
        trip_change: { to_trip_id: TRIP2 },
        room_changes: [
          { booking_pilgrim_id: hanan.booking_pilgrim_id, room_type_count_id: ROOMS.t2.two },
          { booking_pilgrim_id: malika.booking_pilgrim_id, room_type_count_id: ROOMS.t2.two },
        ],
      }),
    );
  });
});

describe('C1 / C2 — persons step', () => {
  const omar = person(20, ['Omar', 'Haddou'], { type: 'main', email: 'wc01@x.nl' });
  const leila = person(21, ['Leila', 'Haddou'], { email: 'wc03@x.nl' });

  it('C2: replacing the main booker needs a new main booker with an email', async () => {
    const api = fakeApi({ options: options({ persons: [omar, leila] }) });
    const { user } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', { name: 'Vervangen Omar Haddou' }));
    await user.type(screen.getByLabelText('Voornaam'), 'Karim');
    await user.type(screen.getByLabelText('Achternaam'), 'Ouazzani');
    await user.selectOptions(screen.getByLabelText('Geslacht'), 'male');
    await user.type(screen.getByLabelText('Geboortedatum'), '1979-12-11');
    await user.click(screen.getByRole('button', { name: 'Opslaan' }));
    expect(screen.getByText('Wordt vervangen door Karim Ouazzani')).toBeInTheDocument();
    expect(screen.getByTestId('amendment-step-problem')).toHaveTextContent(
      'Kies een nieuwe hoofdboeker.',
    );
    expect(screen.getByRole('button', next)).toBeDisabled();
    const choice = within(screen.getByTestId('amendment-main-booker'));
    await user.click(choice.getByLabelText(/Karim Ouazzani/));
    expect(screen.getByTestId('amendment-step-problem')).toHaveTextContent('e-mailadres nodig');
    await user.click(choice.getByLabelText(/Leila Haddou/));
    expect(screen.queryByTestId('amendment-step-problem')).toBeNull();
    expect(api.calls).toHaveLength(1);
  });

  it('C1: a removed person’s extras can be dropped or linked to another person', async () => {
    fakeApi({
      options: options({
        persons: [omar, leila],
        extras: [baggage(omar.booking_pilgrim_id, 1), baggage(leila.booking_pilgrim_id, 2)],
      }),
    });
    const { user } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', { name: 'Verwijderen Leila Haddou' }));
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', next));
    const removed = within(
      await screen.findByTestId(`amendment-removed-extras-${leila.booking_pilgrim_id}`),
    );
    expect(removed.getByLabelText('Vervallen')).toBeChecked();
    await user.click(removed.getByLabelText('Koppelen aan Omar Haddou'));
    expect(
      screen.getByRole('status', { name: 'Extra bagage 23 kg — Omar Haddou' }),
    ).toHaveTextContent('3');
  });
});

describe('#839 — a trip without priced room types', () => {
  it('says so in the rooms step', async () => {
    const badr = person(40, ['Badr', 'A'], { type: 'main', email: 'badr@x.nl' });
    fakeApi({ options: { ...options({ persons: [badr] }), room_types: [] } });
    const { user } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', next));

    expect(await screen.findByTestId('amendment-no-room-types')).toHaveTextContent(
      'Deze reis heeft geen boekbare kamertypes met een prijs.',
    );
    expect(screen.getByLabelText('Badr A')).toHaveValue(ROOMS.t1.two);
  });
});
