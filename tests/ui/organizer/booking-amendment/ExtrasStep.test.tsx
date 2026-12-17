import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  baggage,
  options,
  person,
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

// Card #650 round 3: the "Extra's" step of the wizard shows the matrix and keeps its rules.

const yassin = person(1, ['Yassin', 'Bakkali'], { type: 'main', email: 'rihlaah+wa01@gmail.com' });
const samira = person(2, ['Samira', 'Bakkali']);
const next = { name: 'Volgende' };

let api: FakeApi;

beforeEach(() => {
  api = {
    options: options({
      persons: [yassin, samira],
      extras: [baggage(yassin.booking_pilgrim_id, 1)],
    }),
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({ status: 200, body: { success: true, mail_sent: true } }),
    calls: [],
  };
  installFakeApi(api);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const previewBodies = () =>
  api.calls.filter((call) => call.url.endsWith('/amendments/preview')).map((call) => call.body);

async function openExtrasStep() {
  const rendered = renderWizard();
  await screen.findByTestId('amendment-step-trip');
  for (const step of ['persons', 'rooms', 'extras']) {
    await rendered.user.click(screen.getByRole('button', next));
    await screen.findByTestId(`amendment-step-${step}`);
  }
  return rendered.user;
}

describe('ExtrasStep — matrix', () => {
  it('shows each per-person extra as a row with the booked quantities', async () => {
    await openExtrasStep();
    const table = screen.getByRole('table', { name: "Extra's per pelgrim" });
    expect(
      within(table).getByRole('rowheader', { name: 'Extra bagage 23 kg' }),
    ).toBeInTheDocument();
    expect(within(table).queryByRole('rowheader', { name: 'Luchthaventransfer' })).toBeNull();
    const held = screen.getByRole('status', { name: 'Extra bagage 23 kg — Yassin Bakkali' });
    expect(held).toHaveTextContent('1');
    expect(screen.getByText("Totaal boeking: 1 extra's")).toBeInTheDocument();
  });

  it('sends the quantity the organizer steps to with the amendment', async () => {
    const user = await openExtrasStep();
    await user.click(
      screen.getByRole('button', { name: 'Extra bagage 23 kg voor Samira Bakkali verhogen' }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Extra bagage 23 kg voor Yassin Bakkali verlagen' }),
    );
    await user.click(screen.getByRole('button', next));
    await user.click(screen.getByRole('button', next));
    await screen.findByTestId('amendment-step-overview');
    await waitFor(() => expect(previewBodies()).not.toHaveLength(0));
    expect(previewBodies().at(-1)).toMatchObject({
      extras_changes: expect.arrayContaining([
        {
          booking_pilgrim_id: samira.booking_pilgrim_id,
          extra_code: 'BAGGAGE23',
          quantity: 1,
        },
        {
          booking_pilgrim_id: yassin.booking_pilgrim_id,
          extra_code: 'BAGGAGE23',
          quantity: 0,
        },
      ]),
    });
  });
});
