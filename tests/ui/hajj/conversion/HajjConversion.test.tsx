import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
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
    firstName: 'Ahmed',
    email: 'ahmed@example.com',
    relationship: null,
    isMainApplicant: true,
    roomType: '2-persoons',
    match: null,
    alreadyOnTrip: false,
    account: 'own',
    ...overrides,
  };
}

const preview = (overrides: object = {}) => ({
  registrationNumber: 'HAJ-1',
  name: 'Ahmed Ali',
  seasonId: 's-1',
  packageName: 'B5610',
  roomType: '3-persoons',
  trip: TRIP,
  persons: [person()],
  missing: [],
  ...overrides,
});

function converted(overrides: object = {}) {
  return {
    personId: 'person-1',
    name: 'Ahmed Ali',
    firstName: 'Ahmed',
    isMainApplicant: true,
    account: 'invited',
    alreadyOnTrip: false,
    ...overrides,
  };
}

const RESULT = {
  registrationNumber: 'HAJ-1',
  mailAddress: 'ahmed@example.com',
  trip: TRIP,
  persons: [
    converted({ account: 'later' }),
    converted({
      personId: 'person-2',
      name: 'Sara Ali',
      isMainApplicant: false,
      account: 'linked',
    }),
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

const READY = { id: 'reg-1', status: 'package_bought', detailsState: 'complete' } as const;
const dialog = () => screen.findByRole('dialog');
const convertNow = async () =>
  userEvent.click(within(await dialog()).getByRole('button', { name: 'Omzetten naar reis' }));

async function openCheck(title = 'Omzetten naar reis') {
  const view = panel(READY);
  await click('Omzetten naar reis');
  await screen.findByRole('dialog', { name: title });
  await screen.findByText('HAJ-1 · Ahmed Ali');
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
            relationship: 'partner',
            match: { name: 'Sara Ali', by: 'name', nameDiffers: false },
            alreadyOnTrip: true,
          }),
          person({
            personId: 'person-3',
            name: 'Omar Ali',
            isMainApplicant: false,
            relationship: 'child',
            account: 'linked',
          }),
        ],
      }),
    );

    await openCheck();

    expect(mocks.fetch).toHaveBeenCalledWith('/api/organizer/hajj/registrations/reg-1/conversion');
    expect(screen.getByText('10-05-2027 – 01-06-2027 · pakket B5610')).toBeInTheDocument();
    expect(screen.getByText('3 reizigers · 3-persoonskamer')).toBeInTheDocument();
    expect(screen.getByText('Hoofdaanvrager · ahmed@example.com')).toBeInTheDocument();
    expect(screen.getByText('Partner · eigen account')).toBeInTheDocument();
    expect(screen.getByText('Kind · gekoppeld aan Ahmed')).toBeInTheDocument();
    expect(screen.getByText(/Bestaande pelgrim: Fatima Ali/)).toHaveTextContent(
      'zelfde e-mailadres',
    );
    expect(screen.getByText(/Bestaande pelgrim: Sara Ali/)).toHaveTextContent(
      'zelfde naam en geboortedatum',
    );
    expect(screen.getAllByText('Nieuwe pelgrim')).toHaveLength(1);
    expect(screen.getByText('Staat al op deze reis')).toBeInTheDocument();
    expect(screen.getAllByText(/hoort bij een bestaande pelgrim met een andere naam/)).toHaveLength(
      1,
    );
  });

  it('writes the room type per traveller when they differ', async () => {
    mocks.fetch.mockResolvedValue(preview({ roomType: null }));

    await openCheck();

    expect(screen.getByText('1 reiziger')).toBeInTheDocument();
    expect(
      screen.getByText('Hoofdaanvrager · ahmed@example.com · 2-persoonskamer'),
    ).toBeInTheDocument();
  });

  it('says that the check failed', async () => {
    mocks.fetch.mockRejectedValue(new Error('down'));
    panel(READY);

    await click('Omzetten naar reis');

    expect(await screen.findByRole('alert')).toHaveTextContent('De controle is niet gelukt.');
  });
});

describe('conversion: not ready yet (card #764)', () => {
  const missing = (code: string, overrides: object = {}) => ({
    code,
    field: null,
    personId: null,
    personName: null,
    sortOrder: null,
    expiryDate: null,
    ...overrides,
  });
  const AHMED = { personId: 'person-1', personName: 'Ahmed Ali', sortOrder: 0 };
  const NOT_READY = 'Nog niet klaar om om te zetten';

  it('separates what the organiser solves from what the customer hands in', async () => {
    mocks.fetch.mockResolvedValue(
      preview({
        missing: [
          missing('PACKAGE_TRIP_MISSING'),
          missing('DUPLICATE_PILGRIM', AHMED),
          missing('NUSUK_REFERENCE_MISSING'),
          missing('PERSON_FIELD_MISSING', { ...AHMED, field: 'photo' }),
          missing('PASSPORT_NOT_VALID', { ...AHMED, expiryDate: '2029-09-30' }),
          missing('COMPANION_MISSING', { sortOrder: 2 }),
        ],
      }),
    );

    await openCheck(NOT_READY);

    expect(screen.getByText('Pakket B5610 heeft nog geen reis')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Reis koppelen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/s-1/pakketten',
    );
    // The name is its own element, so that replays can mask it.
    expect(screen.getAllByText('Ahmed Ali')[0].closest('li')).toHaveTextContent(
      /pas het e-mailadres aan.*\(Ahmed Ali\)/,
    );
    const list = screen.getByRole('list', { name: 'Ontbreekt bij de klant' });
    const lines = within(list)
      .getAllByRole('listitem')
      .map((line) => line.textContent);
    expect(lines).toEqual([
      'Nusuk-boekingsnummerAanmelding',
      'PasfotoAhmed Ali',
      'Paspoort niet lang genoeg geldig (tot 30-09-2029)Ahmed Ali',
      'Alle gegevensMedereiziger 2',
    ]);
    expect(
      within(await dialog()).queryByRole('button', { name: 'Omzetten naar reis' }),
    ).not.toBeInTheDocument();
  });

  it('asks the customer for it', async () => {
    mocks.fetch.mockResolvedValue(preview({ missing: [missing('NUSUK_REFERENCE_MISSING')] }));
    await openCheck(NOT_READY);

    await click('Vraag om ontbrekende gegevens');

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg-1/package-link',
      'POST',
      { step: 'details' },
    );
    expect(await screen.findByText(/heeft een mail gekregen/)).toBeInTheDocument();
  });

  it('asks nobody for what only the organiser can solve', async () => {
    mocks.fetch.mockResolvedValue(preview({ missing: [missing('PACKAGE_TRIP_MISSING')] }));

    await openCheck(NOT_READY);

    expect(button('Vraag om ontbrekende gegevens')).not.toBeInTheDocument();
  });
});

describe('conversion: result', () => {
  it('converts and shows what went wrong, also once the registration reads as converted', async () => {
    const view = await openCheck();

    await convertNow();

    expect(mocks.send).toHaveBeenCalledWith(
      '/api/organizer/hajj/registrations/reg-1/conversion',
      'POST',
    );
    expect(
      await screen.findByRole('dialog', { name: 'Ingedeeld op Hadj mei 2027' }),
    ).toHaveTextContent('HAJ-1 · 2 reizigers zijn nu pelgrims op deze reis.');
    view.update({ id: 'reg-1', status: 'converted', tripId: 'trip-1' });
    expect(screen.getByText('Pasfoto van Sara Ali')).toBeInTheDocument();
    expect(screen.queryByText('Paspoortkopie van Ahmed Ali')).not.toBeInTheDocument();
    expect(
      screen.getByText('Hoofdaanvrager · startmail volgt als de app voor de reis opengaat'),
    ).toBeInTheDocument();
    expect(screen.getByText('gekoppeld aan het account van Ahmed')).toBeInTheDocument();
    expect(
      screen.getByText('De e-mail over de reis naar ahmed@example.com is niet verstuurd.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar de reis' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen/trip-1',
    );

    await userEvent.click(screen.getAllByRole('button', { name: 'Sluiten' })[1]);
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
        missing: [
          {
            code: 'ADDRESS_MISSING',
            field: null,
            personId: null,
            personName: null,
            sortOrder: null,
          },
        ],
      }),
    );

    await convertNow();

    expect(
      await screen.findByRole('dialog', { name: 'Nog niet klaar om om te zetten' }),
    ).toHaveTextContent('Adres');
  });
});

describe('conversion: app notices (card #819)', () => {
  it.each([
    ['no_account_pages', "geen activatiemail verstuurd: geen accountpagina's ingesteld"],
    ['app_disabled', 'geen account gemaakt: de app van dit bedrijf is uitgeschakeld'],
  ])('says per traveller what %s means', async (account, text) => {
    const persons = [converted({ account })];
    mocks.send.mockResolvedValue({ ok: true, data: { ...RESULT, persons } });
    await openCheck();

    await convertNow();

    expect(await screen.findByText(new RegExp(`Hoofdaanvrager · ${text}`))).toBeInTheDocument();
  });

  it('shows the refusal of a disabled app', async () => {
    const message =
      'De app van dit bedrijf is uitgeschakeld: er kunnen geen personen worden toegevoegd.';
    mocks.send.mockResolvedValue({ ok: false, status: 409, code: 'APP_DISABLED', message });
    await openCheck();

    await convertNow();

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});
