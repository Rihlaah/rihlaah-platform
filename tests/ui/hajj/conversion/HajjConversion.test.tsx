import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import HajjStatusPanel from '@/components/hajj/registration-status/HajjStatusPanel';

import { registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const wrapper = await intlWrapper('nl');

// Card #772: "Omzetten naar reis" on a registration with a bought package: a check screen first,
// then the result, which stays on screen after the registration reads as converted.

const mocks = vi.hoisted(() => ({ send: vi.fn(), fetch: vi.fn() }));

vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({
  sendHajjRequest: mocks.send,
  fetchHajjDashboard: mocks.fetch,
}));

const TRIP = {
  id: 'trip-1',
  name: 'Hadj mei 2027',
  startDate: '2027-05-10',
  endDate: '2027-06-01',
};

function person(overrides: object = {}) {
  return {
    personId: 'person-1',
    name: 'Ahmed Ali',
    isMainApplicant: true,
    roomType: '2-persoons',
    match: null,
    alreadyOnTrip: false,
    account: 'own',
    ...overrides,
  };
}

const preview = (overrides: object = {}) => ({
  trip: TRIP,
  persons: [person()],
  missing: [],
  ...overrides,
});

const RESULT = {
  trip: TRIP,
  persons: [
    { personId: 'person-1', name: 'Ahmed Ali', account: 'invited', alreadyOnTrip: false },
    { personId: 'person-2', name: 'Sara Ali', account: 'linked', alreadyOnTrip: false },
  ],
  documents: [
    { personId: 'person-1', name: 'Ahmed Ali', kind: 'passport', outcome: 'copied' },
    { personId: 'person-2', name: 'Sara Ali', kind: 'pasfoto', outcome: 'failed' },
  ],
  mail: 'failed',
};

function panel(registration: Partial<HajjRegistrationDetail>) {
  const client = new QueryClient();
  const element = (status: Partial<HajjRegistrationDetail>) => (
    <QueryClientProvider client={client}>
      <HajjStatusPanel registration={registrationDetail(status)} />
    </QueryClientProvider>
  );
  const view = render(element(registration), { wrapper });
  return { update: (next: Partial<HajjRegistrationDetail>) => view.rerender(element(next)) };
}

const button = (name: string) => screen.queryByRole('button', { name });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

async function openCheck() {
  const view = panel({ id: 'reg-1', status: 'package_bought' });
  await click('Omzetten naar reis');
  await screen.findByText('Hadj mei 2027');
  return view;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.fetch.mockResolvedValue(preview());
  mocks.send.mockResolvedValue({ ok: true, data: RESULT });
});

describe('conversion: offered', () => {
  it.each(['new', 'no_package', 'cancelled', 'converted'] as const)(
    'not for status %s',
    (status) => {
      panel({ status });

      expect(button('Omzetten naar reis')).not.toBeInTheDocument();
    },
  );
});

describe('conversion: check screen', () => {
  it('shows the trip, the travellers and who they are', async () => {
    mocks.fetch.mockResolvedValue(
      preview({
        persons: [
          person({ match: { name: 'Fatima Ali', by: 'email', nameDiffers: true } }),
          person({
            personId: 'person-2',
            name: 'Sara Ali',
            isMainApplicant: false,
            match: { name: 'Sara Ali', by: 'name', nameDiffers: false },
            alreadyOnTrip: true,
          }),
          person({
            personId: 'person-3',
            name: 'Omar Ali',
            isMainApplicant: false,
            account: 'linked',
          }),
        ],
      }),
    );

    await openCheck();

    expect(mocks.fetch).toHaveBeenCalledWith('/api/organizer/hajj/registrations/reg-1/conversion');
    expect(screen.getByText(/10 mei.*1 juni 2027/)).toBeInTheDocument();
    expect(screen.getByText(/Bestaande pelgrim: Fatima Ali/)).toHaveTextContent(
      'zelfde e-mailadres',
    );
    expect(screen.getByText(/Bestaande pelgrim: Sara Ali/)).toHaveTextContent(
      'zelfde naam en geboortedatum',
    );
    expect(screen.getByText('Nieuwe pelgrim')).toBeInTheDocument();
    expect(screen.getAllByText('Eigen account')).toHaveLength(2);
    expect(screen.getByText('Wordt gekoppeld aan de hoofdaanvrager')).toBeInTheDocument();
    expect(screen.getByText('Staat al op deze reis')).toBeInTheDocument();
    expect(screen.getAllByText(/hoort bij een bestaande pelgrim met een andere naam/)).toHaveLength(
      1,
    );
    expect(screen.getByRole('button', { name: 'Omzetten' })).toBeEnabled();
  });

  it('lists everything missing and cannot convert until it is complete', async () => {
    mocks.fetch.mockResolvedValue(
      preview({
        missing: [
          { code: 'PACKAGE_TRIP_MISSING', field: null, personId: null, personName: null },
          {
            code: 'PERSON_FIELD_MISSING',
            field: 'photo',
            personId: 'person-1',
            personName: 'Ahmed Ali',
          },
          { code: 'DUPLICATE_PILGRIM', field: null, personId: 'person-1', personName: 'Ahmed Ali' },
        ],
      }),
    );

    await openCheck();

    expect(screen.getByText('Reis bij het pakket')).toBeInTheDocument();
    expect(screen.getByText('Pasfoto (Ahmed Ali)')).toBeInTheDocument();
    expect(screen.getByText(/pas het e-mailadres aan.*\(Ahmed Ali\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Omzetten' })).toBeDisabled();
  });

  it('says that the check failed', async () => {
    mocks.fetch.mockRejectedValue(new Error('down'));
    panel({ status: 'package_bought' });

    await click('Omzetten naar reis');

    expect(await screen.findByRole('alert')).toHaveTextContent('De controle is niet gelukt.');
  });
});

describe('conversion: result', () => {
  it('converts and shows what went wrong, also once the registration reads as converted', async () => {
    const view = await openCheck();

    await click('Omzetten');

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg-1/conversion',
      'POST',
    );
    expect(await screen.findByText(/ingedeeld op de reis Hadj mei 2027/)).toBeInTheDocument();
    view.update({ id: 'reg-1', status: 'converted', tripId: 'trip-1' });
    expect(screen.getByText('Pasfoto van Sara Ali')).toBeInTheDocument();
    expect(screen.queryByText('Paspoortkopie van Ahmed Ali')).not.toBeInTheDocument();
    expect(screen.getByText(/Startmail voor de app wordt verstuurd/)).toBeInTheDocument();
    expect(
      screen.getByText('Sara Ali: Gekoppeld aan het account van de hoofdaanvrager'),
    ).toBeInTheDocument();
    expect(screen.getByText('De e-mail over de reis is niet verstuurd.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Naar de Hadj-reis' })[0]).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen/trip-1',
    );

    await click('Sluiten');
    await waitFor(() => expect(screen.queryByText(/Pasfoto van/)).not.toBeInTheDocument());
  });

  it('shows what the server still misses', async () => {
    mocks.send.mockResolvedValue({
      ok: false,
      status: 409,
      code: 'REGISTRATION_INCOMPLETE',
      message: 'Er ontbreken nog gegevens.',
      fields: [],
    });
    await openCheck();
    mocks.fetch.mockResolvedValue(
      preview({
        missing: [{ code: 'ADDRESS_MISSING', field: null, personId: null, personName: null }],
      }),
    );

    await click('Omzetten');

    expect(await screen.findByRole('alert')).toHaveTextContent('Er ontbreken nog gegevens.');
    expect(await screen.findByText('Adres')).toBeInTheDocument();
    await waitFor(() => expect(button('Omzetten')).toBeDisabled());
  });
});

describe('conversion: app notices (card #819)', () => {
  it.each([
    ['no_account_pages', "Geen activatiemail verstuurd: geen accountpagina's ingesteld"],
    ['app_disabled', 'Geen account gemaakt: de app van dit bedrijf is uitgeschakeld.'],
  ])('says per traveller what %s means', async (account, text) => {
    const persons = [{ personId: 'person-1', name: 'Ahmed Ali', account, alreadyOnTrip: false }];
    mocks.send.mockResolvedValue({ ok: true, data: { ...RESULT, persons } });
    await openCheck();

    await click('Omzetten');

    expect(await screen.findByText(new RegExp(`Ahmed Ali: ${text}`))).toBeInTheDocument();
  });

  it('shows the refusal of a disabled app', async () => {
    const message =
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
    mocks.send.mockResolvedValue({ ok: false, status: 409, code: 'APP_DISABLED', message });
    await openCheck();

    await click('Omzetten');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});
