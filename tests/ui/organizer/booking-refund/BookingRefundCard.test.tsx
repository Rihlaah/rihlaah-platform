import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  BOOKING_ID,
  CASH,
  detail,
  type FakeBackend,
  installBackend,
  ONLINE,
  payment,
  refundRow,
  renderRefundPage,
  RETAINED,
  typeAmount,
} from './refund-harness';

// Card #648, test plan B3 / B4 / C3 / D1.

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { access_token: 'token' } } }) },
  },
}));
vi.mock('@/lib/storage/organization-storage', () => ({
  getCurrentOrganizationId: () => 'org-1',
  withSelectedOrganization: (url: string) => url,
}));

const ONLY_CASH = 'Het meerdere kan alleen contant of per overboeking terugbetaald worden';
const SUCCESS = {
  status: 200,
  body: {
    success: true,
    online_refunded: 150,
    cash_refunded: 50,
    retained: 0,
    refunds_pending: false,
    invoice_id: null,
    credit_note_id: null,
  },
};

let backend: FakeBackend;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
  backend = { detail: detail(), refundReplies: [], refundCalls: [], detailCalls: 0 };
  installBackend(backend);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function openModal(user: ReturnType<typeof renderRefundPage>) {
  await user.click(await screen.findByRole('button', { name: 'Terugbetalen' }));
  return screen.findByTestId('refund-credit-modal');
}

describe('button visibility', () => {
  it('shows "Terugbetalen" for an overpaid booking', async () => {
    renderRefundPage();
    expect(await screen.findByTestId('refund-credit-button')).toHaveTextContent('Terugbetalen');
  });

  it('is absent when the booking is paid', async () => {
    backend.detail = detail({ payment_status: 'paid' }, 0);
    renderRefundPage();
    await waitFor(() => expect(backend.detailCalls).toBe(1));
    expect(screen.queryByTestId('refund-credit-button')).not.toBeInTheDocument();
  });

  it('is absent when the booking is cancelled', async () => {
    backend.detail = detail({ booking_status: 'cancelled' });
    renderRefundPage();
    await waitFor(() => expect(backend.detailCalls).toBe(1));
    expect(screen.queryByTestId('refund-credit-button')).not.toBeInTheDocument();
  });
});

describe('B4: credit 200, max online 2.000', () => {
  it('shows the credit, the maximum and the payments with what was refunded', async () => {
    backend.detail = detail({ payments: [payment({ amount: 2200, refunded_amount: 25 })] });
    const modal = within(await openModal(renderRefundPage()));
    expect(modal.getByTestId('refund-credit-amount')).toHaveTextContent(/^Tegoed: €\s200,00$/);
    expect(modal.getByText(/Waarvan maximaal €\s2\.000,00 online terug te betalen/)).toBeVisible();
    expect(modal.getByTestId('refund-payment-pay-1')).toHaveTextContent(
      /Stripe: €\s2\.200,00 — al terugbetaald: €\s25,00/,
    );
    expect(modal.getByTestId('refund-credit-left')).toHaveTextContent(/Nog te verdelen: €\s200,00/);
    expect(modal.getByTestId('refund-credit-confirm')).toBeDisabled();
  });

  it('refuses 250, then refunds 150 online + 50 cash and refetches', async () => {
    backend.refundReplies.push(SUCCESS);
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '250');
    expect(modal.getByTestId('refund-credit-problem')).toHaveTextContent(
      /Het totaal moet precies €\s200,00 zijn/,
    );
    expect(modal.getByTestId('refund-credit-confirm')).toBeDisabled();

    await typeAmount(user, ONLINE, '150');
    await typeAmount(user, CASH, '50');
    expect(modal.getByTestId('refund-credit-left')).toHaveTextContent(/Nog te verdelen: €\s0,00/);
    backend.detail = detail({ payment_status: 'paid', refundable_online: 1850 }, 0);
    const detailCallsBefore = backend.detailCalls;
    await user.click(modal.getByTestId('refund-credit-confirm'));

    expect(await screen.findByTestId('refund-credit-result')).toHaveTextContent(
      /Online terugbetaald: €\s150,00/,
    );
    expect(screen.getByTestId('refund-credit-result')).toHaveTextContent(
      /Contant \/ per overboeking geregistreerd: €\s50,00/,
    );
    const [call] = backend.refundCalls;
    expect(call.url).toContain('/functions/v1/booking-refund-credit');
    expect(call.headers.Authorization).toBe('Bearer token');
    // #650: the edge function's CORS does not allow this header; the org goes in the body.
    expect(call.headers['X-Organization-Id']).toBeUndefined();
    expect(call.body).toEqual({
      booking_id: BOOKING_ID,
      organization_id: 'org-1',
      online_amount: 150,
      cash_amount: 50,
      retained_amount: 0,
      request_id: expect.stringMatching(/^[0-9a-f-]{36}$/),
    });
    await waitFor(() => expect(backend.detailCalls).toBeGreaterThan(detailCallsBefore));
    await waitFor(() =>
      expect(screen.queryByTestId('refund-credit-button')).not.toBeInTheDocument(),
    );
    expect(screen.getByTestId('refund-credit-result')).toBeVisible();
  });

  it('marks online refunds that are still processing as "in behandeling"', async () => {
    backend.refundReplies.push({
      status: 200,
      body: { ...SUCCESS.body, refunds_pending: true },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '200');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    expect(await screen.findByTestId('refund-credit-result')).toHaveTextContent(
      /Online terugbetaald: €\s150,00 \(in behandeling\)/,
    );
  });
});

describe('D1: credit 1.200, max online 0', () => {
  beforeEach(() => {
    backend.detail = detail(
      { refundable_online: 0, payments: [payment({ payment_provider: 'cash', amount: 2400 })] },
      1200,
    );
  });

  it('refuses online 100 with the only-cash text and registers cash 1.200', async () => {
    backend.refundReplies.push({
      status: 200,
      body: { ...SUCCESS.body, online_refunded: 0, cash_refunded: 1200 },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    expect(modal.getByText(/Waarvan maximaal €\s0,00 online terug te betalen/)).toBeVisible();
    await typeAmount(user, ONLINE, '100');
    await typeAmount(user, CASH, '1100');
    expect(modal.getByTestId('refund-credit-problem')).toHaveTextContent(ONLY_CASH);
    expect(modal.getByTestId('refund-credit-confirm')).toBeDisabled();

    await typeAmount(user, ONLINE, '0');
    await typeAmount(user, CASH, '1200');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    await screen.findByTestId('refund-credit-result');
    expect(backend.refundCalls[0].body).toMatchObject({
      online_amount: 0,
      cash_amount: 1200,
      retained_amount: 0,
    });
  });
});

describe('retained part and absent maximum', () => {
  it('sends the retained part as wijzigingskosten', async () => {
    backend.refundReplies.push({ status: 200, body: { ...SUCCESS.body, retained: 90 } });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '110');
    await typeAmount(user, RETAINED, '90');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    expect(await screen.findByTestId('refund-credit-result')).toHaveTextContent(
      /Ingehouden als wijzigingskosten: €\s90,00/,
    );
    expect(backend.refundCalls[0].body).toMatchObject({
      online_amount: 110,
      cash_amount: 0,
      retained_amount: 90,
    });
  });

  it('omits the maximum line and does not cap online when refundable_online is absent', async () => {
    backend.detail = detail({ refundable_online: undefined });
    backend.refundReplies.push(SUCCESS);
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    expect(modal.queryByText(/Waarvan maximaal/)).not.toBeInTheDocument();
    await typeAmount(user, ONLINE, '200');
    expect(modal.queryByTestId('refund-credit-problem')).not.toBeInTheDocument();
    expect(modal.getByTestId('refund-credit-confirm')).toBeEnabled();
  });
});

describe('server answers', () => {
  it('shows a refusal and keeps the form', async () => {
    backend.refundReplies.push({
      status: 409,
      body: { code: 'AMENDMENT_IN_PROGRESS', error: 'Er loopt al een wijziging.' },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, CASH, '200');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    expect(await modal.findByTestId('refund-credit-error')).toHaveTextContent(
      'Er loopt al een wijziging.',
    );
    expect(modal.getByTestId('refund-credit-form')).toBeVisible();
  });

  it('shows the card text for a server-side ONLINE_EXCEEDS_REFUNDABLE', async () => {
    backend.detail = detail({ refundable_online: undefined });
    backend.refundReplies.push({
      status: 409,
      body: { code: 'ONLINE_EXCEEDS_REFUNDABLE', error: 'Te veel online.' },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '200');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    expect(await modal.findByTestId('refund-credit-error')).toHaveTextContent(ONLY_CASH);
  });

  it('caps online at the server refundable_online after ONLINE_EXCEEDS_REFUNDABLE', async () => {
    backend.detail = detail({ refundable_online: undefined });
    backend.refundReplies.push({
      status: 409,
      body: { code: 'ONLINE_EXCEEDS_REFUNDABLE', error: 'x', refundable_online: 150 },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '200');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    await modal.findByTestId('refund-credit-error');
    expect(modal.getByText(/Waarvan maximaal €\s150,00 online/)).toBeInTheDocument();
    expect(modal.getByTestId('refund-credit-problem')).toHaveTextContent(ONLY_CASH);
    expect(modal.getByTestId('refund-credit-confirm')).toBeDisabled();
  });

  it('REFUND_PARTIALLY_FAILED shows what succeeded and that the rest is still open', async () => {
    backend.refundReplies.push({
      status: 502,
      body: {
        code: 'REFUND_PARTIALLY_FAILED',
        error: 'Een terugbetaling is mislukt.',
        online_refunded: 100,
        cash_refunded: 0,
        retained: 0,
        refunds_pending: false,
      },
    });
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '150');
    await typeAmount(user, CASH, '50');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    const partial = await screen.findByTestId('refund-credit-partial');
    expect(partial).toHaveTextContent('Een terugbetaling is mislukt.');
    expect(partial).toHaveTextContent(/rest van het tegoed staat nog open/);
    expect(screen.getByTestId('refund-credit-result')).toHaveTextContent(
      /Online terugbetaald: €\s100,00/,
    );
  });
});

describe('request_id', () => {
  it('reuses the id when the same confirm is retried after a network error, then uses a new one', async () => {
    backend.refundReplies.push(
      new Error('network'),
      { status: 409, body: { code: 'AMENDMENT_IN_PROGRESS', error: 'Er loopt al een wijziging.' } },
      SUCCESS,
    );
    const user = renderRefundPage();
    const modal = within(await openModal(user));
    await typeAmount(user, ONLINE, '150');
    await typeAmount(user, CASH, '50');

    await user.click(modal.getByTestId('refund-credit-confirm'));
    expect(await modal.findByTestId('refund-credit-error')).toHaveTextContent(/niet dubbel/);
    await user.click(modal.getByTestId('refund-credit-confirm'));
    await waitFor(() => expect(backend.refundCalls).toHaveLength(2));
    await modal.findByText('Er loopt al een wijziging.');
    await user.click(modal.getByTestId('refund-credit-confirm'));
    await screen.findByTestId('refund-credit-result');

    const ids = backend.refundCalls.map((call) => call.body.request_id);
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[1]);
  });
});

describe('refund list', () => {
  const LABELS: Array<[string, string]> = [
    ['succeeded', 'Terugbetaald'],
    ['paid', 'Terugbetaald'],
    ['initiated', 'In behandeling'],
    ['pending', 'In behandeling'],
    ['requires_action', 'In behandeling'],
    ['queued', 'Wacht op saldo bij Mollie'],
    ['failed', 'Mislukt'],
    ['canceled', 'Mislukt'],
  ];

  it.each(LABELS)('labels a %s refund as "%s" (C3 for queued)', async (status, label) => {
    backend.detail = detail(
      {
        payment_status: 'paid',
        payments: [payment(), refundRow('ref-1', status, { payment_provider: 'mollie' })],
      },
      0,
    );
    renderRefundPage();
    const row = within(await screen.findByTestId('refund-row-ref-1'));
    expect(row.getByText(label)).toBeVisible();
    expect(row.getByText(/Online \(Mollie\)/)).toBeVisible();
    expect(row.getByText(/150,00/)).toBeVisible();
  });

  it('names a cash refund and offers no retry for it', async () => {
    backend.detail = detail({
      payments: [payment(), refundRow('ref-cash', 'succeeded', { payment_provider: 'cash' })],
    });
    renderRefundPage();
    const row = within(await screen.findByTestId('refund-row-ref-cash'));
    expect(row.getByText('Contant')).toBeVisible();
    expect(screen.queryByTestId('refund-retry-ref-cash')).not.toBeInTheDocument();
  });

  it('"Opnieuw proberen" opens the modal with that amount online', async () => {
    backend.detail = detail({ payments: [payment(), refundRow('ref-bad', 'failed')] });
    const user = renderRefundPage();
    await user.click(await screen.findByTestId('refund-retry-ref-bad'));
    expect(await screen.findByLabelText(ONLINE)).toHaveValue('150');
    expect(screen.getByTestId('refund-credit-left')).toHaveTextContent(/Nog te verdelen: €\s50,00/);
  });

  it('caps the retry amount at the current credit', async () => {
    backend.detail = detail({
      payments: [payment(), refundRow('ref-bad', 'failed', { amount: -500 })],
    });
    const user = renderRefundPage();
    await user.click(await screen.findByTestId('refund-retry-ref-bad'));
    expect(await screen.findByLabelText(ONLINE)).toHaveValue('200');
    expect(screen.getByTestId('refund-credit-confirm')).toBeEnabled();
  });

  it('offers no retry once the credit is gone', async () => {
    backend.detail = detail(
      {
        payment_status: 'paid',
        payments: [payment(), refundRow('ref-bad', 'failed')],
      },
      0,
    );
    renderRefundPage();
    await screen.findByTestId('refund-row-ref-bad');
    expect(screen.queryByTestId('refund-retry-ref-bad')).not.toBeInTheDocument();
  });
});
