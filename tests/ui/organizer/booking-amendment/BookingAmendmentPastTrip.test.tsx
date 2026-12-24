import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { options, person } from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
import {
  type FakeApi,
  goToOverview,
  installFakeApi,
  previewFixture,
  renderWizard,
  waitForConfirmable,
} from './amendment-wizard-harness';

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => '00000000-0000-4000-8000-000000000003',
}));

const PAYMENT_LINK = 'Stuur betaallink voor het openstaande bedrag';
const NOTE =
  'De reis is vertrokken; een betaallink kan niet meer betaald worden. Registreer een betaling handmatig.';
const DEPARTED = { id: 't1', name: 'Reis', start_date: '2020-01-01', end_date: '2099-01-01' };

let api: FakeApi;

function installApi(bookingStatus: string) {
  const base = options({ persons: [person(1, ['Yassin', 'Bakkali'], { type: 'main' })] });
  api = {
    options: {
      ...base,
      booking_status: bookingStatus,
      current_trip: DEPARTED,
      offer_trip: DEPARTED,
      trips: [
        { ...DEPARTED, id: 'next', name: 'Volgende reis', start_date: '2099-01-01' },
        { ...DEPARTED, id: 'gone', name: 'Vorige reis', past: 'departed' },
        { ...DEPARTED, id: 'old', name: 'Oude reis', past: 'archived' },
      ],
    },
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({ status: 200, body: { success: true, booking: {}, balance: 0 } }),
    calls: [],
  };
  installFakeApi(api);
}

const applied = () => api.calls.find((call) => call.url.endsWith('/amendments'))?.body;

beforeEach(() => installApi('pending'));
afterEach(() => vi.unstubAllGlobals());

describe('BookingAmendmentWizard on a departed trip (card #814)', () => {
  it('labels the departed and archived trips it offers', async () => {
    renderWizard();
    await screen.findByTestId('amendment-step-trip');
    const labels = screen.getAllByRole('option').map((option) => option.textContent ?? '');
    expect(labels).toHaveLength(4);
    expect(labels[1]).toMatch(/^Volgende reis \(.*\)$/);
    expect(labels[2]).toMatch(/^Vorige reis \(.*\) · Vertrokken$/);
    expect(labels[3]).toMatch(/^Oude reis \(.*\) · Gearchiveerd$/);
  });

  it('turns the payment link off, with the reason, for a pending booking', async () => {
    const { user } = renderWizard();
    await goToOverview(user);
    const linkBox = await screen.findByLabelText(PAYMENT_LINK);
    expect(linkBox).toBeDisabled();
    expect(linkBox).not.toBeChecked();
    expect(linkBox).toHaveAccessibleDescription(NOTE);
    await user.click(await waitForConfirmable());
    await screen.findByTestId('amendment-result');
    expect(applied()).toMatchObject({ send_payment_link: false });
  });

  it('keeps the payment link for a confirmed booking', async () => {
    installApi('confirmed');
    const { user } = renderWizard();
    await goToOverview(user);
    const linkBox = await screen.findByLabelText(PAYMENT_LINK);
    expect(linkBox).toBeEnabled();
    expect(linkBox).toBeChecked();
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});
