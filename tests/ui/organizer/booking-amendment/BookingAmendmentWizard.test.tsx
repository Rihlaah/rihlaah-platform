import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AMENDMENT_IN_PROGRESS_TEXT,
  PRICE_CHANGED_TEXT,
} from '@/lib/booking-amendment/amendment-copy';

import {
  baggage,
  options,
  person,
  ROOMS,
} from '../../../unit/lib/booking-amendment/amendment-wizard-fixtures';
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

const yassin = person(1, ['Yassin', 'Bakkali'], { type: 'main', email: 'rihlaah+wa01@gmail.com' });
const samira = person(2, ['Samira', 'Bakkali']);

let api: FakeApi;

beforeEach(() => {
  api = {
    options: options({
      persons: [yassin, samira],
      extras: [baggage(yassin.booking_pilgrim_id, 1), baggage(samira.booking_pilgrim_id, 1)],
    }),
    preview: () => ({ status: 200, body: previewFixture() }),
    apply: () => ({
      status: 200,
      body: {
        success: true,
        booking: { total_amount: 5240 },
        balance: 4295,
        payment_status: 'deposit_paid',
        refund: { online_refunded: 200, cash_refunded: 30, retained: 10, refunds_pending: true },
        payment_link: { url: 'https://pay.test', amount: 4295 },
        completion_link_sent: true,
        mail_sent: true,
      },
    }),
    calls: [],
  };
  installFakeApi(api);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const callsTo = (suffix: string) =>
  api.calls.filter((call) => call.method === 'POST' && call.url.endsWith(suffix));

async function addIlyas(user: ReturnType<typeof renderWizard>['user']) {
  await user.click(screen.getByRole('button', { name: 'Persoon toevoegen' }));
  await user.type(screen.getByLabelText('Voornaam'), 'Ilyas');
  await user.type(screen.getByLabelText('Achternaam'), 'Bakkali');
  await user.selectOptions(screen.getByLabelText('Geslacht'), 'male');
  fireEvent.change(screen.getByLabelText('Geboortedatum'), { target: { value: '2001-01-20' } });
  await user.type(screen.getByLabelText(/E-mailadres/), 'rihlaah+wa02@gmail.com');
  await user.click(screen.getByRole('button', { name: 'Opslaan' }));
}

describe('BookingAmendmentWizard — A1 through every step', () => {
  it('adds a person, previews and confirms with the payment link', async () => {
    const { user, invalidate } = renderWizard();
    await screen.findByTestId('amendment-step-trip');
    expect(screen.getByLabelText('Verplaatsen naar reis')).toHaveValue('');
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await addIlyas(user);
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    expect(screen.getByTestId('amendment-step-problem')).toHaveTextContent('Ilyas Bakkali');
    await user.selectOptions(screen.getByLabelText('Ilyas Bakkali'), ROOMS.t1.one);
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await user.click(
      screen.getByRole('button', { name: 'Extra bagage 23 kg voor Ilyas Bakkali verhogen' }),
    );
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await user.click(screen.getByRole('button', { name: 'Volgende' }));
    await screen.findByTestId('amendment-step-overview');

    expect(await screen.findAllByText('prijs van toen')).toHaveLength(1);
    expect(screen.getAllByText('huidige prijs')).toHaveLength(2);
    expect(screen.getByTestId('amendment-totals')).toHaveTextContent('Openstaand');
    const linkBox = screen.getByLabelText('Stuur betaallink voor het openstaande bedrag');
    expect(linkBox).toBeChecked();

    await user.click(await waitForConfirmable());
    const result = await screen.findByTestId('amendment-result');
    expect(result).toHaveTextContent('Mail verstuurd');
    expect(result).toHaveTextContent('Betaallink verstuurd (€ 4.295,00)');
    expect(result).toHaveTextContent('Invullink verstuurd');
    expect(result).toHaveTextContent('Online terugbetaald: € 200,00 (in behandeling)');
    expect(result).toHaveTextContent('Contant / per overboeking terugbetaald: € 30,00');
    expect(result).toHaveTextContent('Ingehouden als wijzigingskosten: € 10,00');
    expect(screen.getByTestId('amendment-result-balance')).toHaveTextContent(
      'Nog te betalen € 4.295,00',
    );
    expect(screen.getByTestId('amendment-result-status')).toHaveTextContent('Deels betaald');

    const [apply] = callsTo('/amendments');
    expect(apply.body).toEqual({
      expected_version: 7,
      trip_change: null,
      add: [
        {
          client_ref: 'nieuw-1',
          first_name: 'Ilyas',
          last_name: 'Bakkali',
          gender: 'male',
          date_of_birth: '2001-01-20',
          email: 'rihlaah+wa02@gmail.com',
          person_type_label: 'Volwassenen',
        },
      ],
      remove: [],
      replace: [],
      main_booker: null,
      room_changes: [{ client_ref: 'nieuw-1', room_type_count_id: ROOMS.t1.one }],
      extras_changes: [{ client_ref: 'nieuw-1', extra_code: 'BAGGAGE23', quantity: 1 }],
      discount: { action: 'keep', code: null },
      expected_total: 5240,
      credit_choice: { type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 },
      send_payment_link: true,
    });
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['bookings'] }));
  });

  it('makes no preview call after a successful apply', async () => {
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    await screen.findByTestId('amendment-result');
    const previewsAtResult = callsTo('/amendments/preview').length;
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(callsTo('/amendments/preview')).toHaveLength(previewsAtResult);
  });
});

describe('BookingAmendmentWizard — overview', () => {
  it('shows warnings as notices and blocks Bevestigen on errors', async () => {
    api.preview = () => ({
      status: 200,
      body: previewFixture({
        warnings: [{ code: 'ROOM_ASSIGNMENT_LOST', persons: ['Fatima Zahra Amrani'] }],
        errors: [{ code: 'DISCOUNT_EXPIRED' }],
      }),
    });
    const { user } = renderWizard();
    await goToOverview(user);
    expect(await screen.findByTestId('amendment-warning')).toHaveTextContent(
      'De kamerindeling vervalt voor Fatima Zahra Amrani',
    );
    expect(screen.getByTestId('amendment-error')).toHaveTextContent(
      'Deze kortingscode is verlopen.',
    );
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.getByTestId('amendment-confirm')).toBeDisabled();
  });

  it('A5: partial refund shows the retained wijzigingskosten and sends B19 amounts', async () => {
    api.preview = () => ({
      status: 200,
      body: previewFixture({
        new_total: 3150,
        expected_total: 3150,
        balance_after: 0,
        credit_after: 2090,
      }),
    });
    api.apply = () => ({
      status: 200,
      body: { success: true, booking: { total_amount: 3150 }, balance: -20, refund: null },
    });
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await screen.findByLabelText(/Deels terugbetalen/));
    await user.type(screen.getByLabelText('Online terugbetalen (€)'), '2000');
    expect(screen.getByTestId('amendment-retained')).toHaveTextContent('90,00');
    expect(screen.queryByLabelText('Stuur betaallink voor het openstaande bedrag')).toBeNull();
    await user.click(await waitForConfirmable());
    const result = await screen.findByTestId('amendment-result');
    // No `refund` in the answer: falls back to the sent credit_choice.
    expect(result).toHaveTextContent('Online terugbetaald: € 2.000,00');
    expect(result).not.toHaveTextContent('(in behandeling)');
    expect(screen.getByTestId('amendment-result-balance')).toHaveTextContent('Tegoed € 20,00');
    expect(callsTo('/amendments')[0].body).toMatchObject({
      credit_choice: { type: 'partial', online_amount: 2000, cash_amount: 0, retained_amount: 90 },
      send_payment_link: false,
    });
  });

  it('D1: refuses online above refundable_online and passes cash', async () => {
    api.preview = () => ({
      status: 200,
      body: previewFixture({
        new_total: 1200,
        expected_total: 1200,
        balance_after: 0,
        credit_after: 1200,
      }),
    });
    const { user } = renderWizard({ refundable_online: 0 });
    await goToOverview(user);
    const online = await screen.findByLabelText('Online terugbetalen (€)');
    await waitFor(() => expect(online).toHaveValue('0'));
    expect(screen.getByLabelText('Contant / per overboeking terugbetaald (€)')).toHaveValue('1200');
    await user.clear(online);
    await user.type(online, '100');
    expect(
      screen.getByText('Het meerdere kan alleen contant of per overboeking terugbetaald worden'),
    ).toBeInTheDocument();
    expect(screen.getByTestId('amendment-confirm')).toBeDisabled();
    await user.clear(online);
    await user.type(online, '0');
    await waitForConfirmable();
  });
});

describe('BookingAmendmentWizard — confirm answers', () => {
  it('PRICE_CHANGED: tells the organizer and previews again', async () => {
    api.apply = () => ({
      status: 409,
      body: { code: 'PRICE_CHANGED', error: 'x', new_total: 5300 },
    });
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    expect(await screen.findByTestId('amendment-notice')).toHaveTextContent(PRICE_CHANGED_TEXT);
    await waitFor(() => expect(callsTo('/preview').length).toBeGreaterThan(1));
    expect(screen.queryByTestId('amendment-result')).toBeNull();
  });

  it('shows the Dutch text of a refusal', async () => {
    api.apply = () => ({ status: 409, body: { code: 'AMENDMENT_IN_PROGRESS', error: 'busy' } });
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    expect(await screen.findByTestId('amendment-notice')).toHaveTextContent(
      AMENDMENT_IN_PROGRESS_TEXT,
    );
  });

  it('shows the server text of an unknown refusal', async () => {
    api.apply = () => ({
      status: 422,
      body: { code: 'RETAINED_EXCEEDS_CREDIT', error: 'Te veel ingehouden.' },
    });
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    expect(await screen.findByTestId('amendment-notice')).toHaveTextContent('Te veel ingehouden.');
  });

  it('502: shows the server text and reloads the booking', async () => {
    const text =
      'De wijziging kon niet worden bevestigd. Controleer de boeking en probeer het zo nodig opnieuw.';
    api.apply = () => ({ status: 502, body: { error: text } });
    const { user, invalidate } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    expect(await screen.findByTestId('amendment-notice')).toHaveTextContent(text);
    expect(invalidate).toHaveBeenCalledWith(expect.objectContaining({ queryKey: ['bookings'] }));
  });

  it('shows the refusal of a disabled app (card #819)', async () => {
    const error =
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
    api.apply = () => ({ status: 409, body: { code: 'APP_DISABLED', error } });
    const { user } = renderWizard();
    await goToOverview(user);
    await user.click(await waitForConfirmable());
    expect(await screen.findByTestId('amendment-notice')).toHaveTextContent(error);
  });
});
