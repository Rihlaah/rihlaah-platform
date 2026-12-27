import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjRegistrationsPage from '@/components/hajj/dashboard/HajjRegistrationsPage';

import { listRow } from '../../../stubs/hajj-list-row';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  HajjDashboardSeason,
  HajjRegistrationListResult,
} from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: the organiser's Hajj registrations list: table, season, search in the URL, paging and
// the three empty states.

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  query: vi.fn(),
  fetchAll: vi.fn(),
  searchParams: { value: '' },
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useSearchParams: () => new URLSearchParams(mocks.searchParams.value),
  notFound: mocks.notFound,
}));
vi.mock('@/lib/repositories/hajj-dashboard-client', () => ({ downloadHajjFile: vi.fn() }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/components/hajj/package-request/HajjRequestDialog', () => ({
  default: ({ step, rows }: { step: string; rows: { id: string }[] }) => (
    <p>
      Vragen {step}: {rows.map((row) => row.id).join(',')}
    </p>
  ),
}));
vi.mock('@/components/hajj/conversion/HajjBulkConvert', () => ({
  default: ({ rows }: { rows: { id: string }[] }) => (
    <p>Omzetten: {rows.map((row) => row.id).join(',')}</p>
  ),
}));
vi.mock('@/lib/repositories/hajj-registration-list-client', () => ({
  fetchAllRegistrations: mocks.fetchAll,
}));
vi.mock('@/components/hajj/registration-add/HajjAddRegistration', () => ({
  default: ({ seasonSlug }: { seasonSlug: string }) => <button>Toevoegen {seasonSlug}</button>,
}));
vi.mock('@/hooks/queries/useHajjDashboard', () => ({
  useHajjRegistrations: (filters: unknown) => mocks.query(filters),
}));

const MAY: HajjDashboardSeason = {
  id: 's2',
  slug: 'hadj-mei-2027',
  name: 'Hadj mei 2027',
  registrationCount: 2,
};
const JUNE: HajjDashboardSeason = {
  id: 's1',
  slug: 'hadj-juni-2026',
  name: 'Hadj juni 2026',
  registrationCount: 1,
};

const ROW = listRow();

function result(overrides: Partial<HajjRegistrationListResult> = {}): HajjRegistrationListResult {
  return {
    seasons: [MAY],
    season: MAY,
    rows: [ROW],
    total: 1,
    counts: {
      active: { registrations: 3, travellers: 7 },
      all: { registrations: 5, travellers: 9 },
    },
    page: 1,
    pageSize: 50,
    ...overrides,
  };
}

function loaded(data: HajjRegistrationListResult) {
  mocks.query.mockReturnValue({ data, isPending: false, error: null });
}

const ORIGINAL_TZ = process.env.TZ;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.searchParams.value = '';
  // The registration moment shows in the viewer's zone (card #681).
  process.env.TZ = 'Europe/Amsterdam';
  loaded(result());
});

afterEach(() => {
  vi.useRealTimers();
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('HajjRegistrationsPage', () => {
  it('shows one row per registration with a link to the detail page', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    const row = screen.getByRole('row', { name: /HAJ-2027-05-0001/ });
    expect(within(row).getByText('Aisha Jansen')).toBeInTheDocument();
    expect(within(row).getByText('aisha@example.com')).toBeInTheDocument();
    expect(within(row).getByText('01-12-2026')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'HAJ-2027-05-0001' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/reg-1',
    );
  });

  it('counts the active registrations and their travellers beside all of them', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(
      screen.getByText('Hadj mei 2027 · 3 actieve aanmeldingen (5 in totaal) · 7 reizigers'),
    ).toBeInTheDocument();
  });

  it('asks the query for the state in the URL', () => {
    mocks.searchParams.value = 'seizoen=hadj-juni-2026&q=aisha&pagina=2';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith({
      season: 'hadj-juni-2026',
      search: 'aisha',
      page: 2,
      view: 'active',
    });
  });

  it('switches season through the URL, keeping the search and dropping the page', async () => {
    mocks.searchParams.value = 'q=aisha&pagina=2';
    loaded(result({ seasons: [MAY, JUNE] }));
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.selectOptions(screen.getByLabelText('Seizoen'), 'hadj-juni-2026');

    expect(mocks.push).toHaveBeenCalledWith(
      '/dashboard/organisator/hadj?seizoen=hadj-juni-2026&q=aisha',
    );
  });

  it('puts the typed search in the URL after a pause, not on every key', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.searchParams.value = 'seizoen=hadj-mei-2027&pagina=3';
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.type(screen.getByRole('searchbox', { name: 'Zoeken' }), 'aisha', {
      advanceTimers: vi.advanceTimersByTime,
    });
    expect(mocks.replace).not.toHaveBeenCalled();
    await act(async () => {
      vi.advanceTimersByTime(400);
    });

    expect(mocks.replace).toHaveBeenCalledTimes(1);
    expect(mocks.replace).toHaveBeenCalledWith(
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=aisha',
    );
  });

  it('names what the search box searches', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(
      screen.getByPlaceholderText('Zoek op nummer, naam, e-mail, telefoon of paspoort'),
    ).toBeVisible();
  });

  it('pages by link and keeps season and search', () => {
    mocks.searchParams.value = 'seizoen=hadj-mei-2027&q=a&pagina=2';
    loaded(result({ total: 120, page: 2 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Pagina 2 van 3')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Vorige' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=a',
    );
    expect(screen.getByRole('link', { name: 'Volgende' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=a&pagina=3',
    );
  });

  it('has no paging for a single page', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.queryByRole('navigation', { name: 'Paginering' })).not.toBeInTheDocument();
  });
});

describe('HajjRegistrationsPage tabs (card #764)', () => {
  const tab = (name: RegExp) => screen.getByRole('link', { name });

  it('starts on the active registrations and counts every tab', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(tab(/^Actief/)).toHaveAttribute('aria-current', 'page');
    expect(tab(/^Actief/)).toHaveTextContent('3');
    expect(tab(/^Alle/)).toHaveTextContent('5');
    expect(tab(/^Geannuleerd/)).toHaveTextContent('0');
  });

  it('opens the tab of the URL', () => {
    mocks.searchParams.value = 'status=no_package';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith(expect.objectContaining({ view: 'no_package' }));
    expect(tab(/^Geen pakket/)).toHaveAttribute('aria-current', 'page');
  });

  it('links to a tab with the season and the search, from the first page', () => {
    mocks.searchParams.value = 'seizoen=hadj-mei-2027&q=a&pagina=2';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(tab(/^Geannuleerd/)).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=a&status=cancelled',
    );
  });

  it('keeps the tab while paging', () => {
    mocks.searchParams.value = 'status=new';
    loaded(result({ total: 120 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByRole('link', { name: 'Volgende' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&status=new&pagina=2',
    );
  });

  it('says no registration has this status', () => {
    mocks.searchParams.value = 'status=converted';
    loaded(result({ rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Er zijn geen aanmeldingen met deze status.')).toBeInTheDocument();
  });

  it('says that a search also finds registrations outside the tab', () => {
    mocks.searchParams.value = 'q=aisha';
    const one = { registrations: 1, travellers: 2 };
    loaded(result({ counts: { active: one, all: { registrations: 2, travellers: 4 } } }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(
      screen.getByRole('link', { name: '1 resultaat buiten Actief – toon alle statussen' }),
    ).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=aisha&status=all',
    );
  });
});

describe('HajjRegistrationsPage open requests (card #764)', () => {
  const counts = {
    all: { registrations: 5, travellers: 9 },
    ask_package: { registrations: 2, travellers: 2 },
    ask_details: { registrations: 1, travellers: 3 },
  };

  it('asks everyone of the season who was not asked yet', async () => {
    loaded(result({ counts }));
    mocks.fetchAll.mockResolvedValue([ROW, listRow({ id: 'reg-9' })]);
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Vraag pakket (2)' }));

    expect(mocks.fetchAll).toHaveBeenCalledWith({
      season: 'hadj-mei-2027',
      search: '',
      view: 'ask_package',
    });
    expect(await screen.findByText('Vragen package_check: reg-1,reg-9')).toBeInTheDocument();
  });

  it('is not there when nobody waits', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.queryByRole('button', { name: /^Vraag/ })).not.toBeInTheDocument();
  });

  it('says that the registrations could not be read', async () => {
    loaded(result({ counts }));
    mocks.fetchAll.mockRejectedValue(new Error('down'));
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(screen.getByRole('button', { name: 'Vraag gegevens (1)' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('konden niet worden geladen');
  });
});

describe('HajjRegistrationsPage empty and error states', () => {
  it('says the organisation has no season yet', () => {
    loaded(result({ seasons: [], season: null, rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Deze organisatie heeft nog geen Hadj-seizoen.')).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('says the season has no registrations yet', () => {
    loaded(result({ rows: [], total: 0, counts: {} }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Er zijn nog geen aanmeldingen voor dit seizoen.')).toBeInTheDocument();
  });

  it('says the search found nothing, and keeps the search box', () => {
    mocks.searchParams.value = 'q=zzz';
    loaded(result({ rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Geen aanmeldingen gevonden voor “zzz”.')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Zoeken' })).toHaveValue('zzz');
  });

  it('shows a loading state while the first read runs', () => {
    mocks.query.mockReturnValue({ data: undefined, isPending: true, error: null });

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByRole('status', { name: 'Laden' })).toBeInTheDocument();
  });

  it('shows a generic error for a failed read', () => {
    mocks.query.mockReturnValue({ data: undefined, isPending: false, error: new Error('x') });

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByRole('alert')).toHaveTextContent('Er is een fout opgetreden');
  });

  it('renders the normal not-found when the module is off or the season is unknown', () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjDashboardHttpError(404),
    });

    expect(() => render(<HajjRegistrationsPage />, { wrapper })).toThrow('NEXT_NOT_FOUND');
  });

  it('offers the CSV export next to the search, for the search that is active', () => {
    mocks.searchParams.value = 'q=aisha';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByRole('button', { name: 'Exporteren (CSV)' })).toBeEnabled();
    expect(screen.getByText(/alleen de aanmeldingen die bij “aisha” passen/i)).toBeVisible();
  });

  it('disables the export when the season has no registrations', () => {
    loaded(result({ rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByRole('button', { name: 'Exporteren (CSV)' })).toBeDisabled();
  });

  it('shows no export without a season', () => {
    loaded(result({ season: null, seasons: [], rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.queryByRole('button', { name: 'Exporteren (CSV)' })).not.toBeInTheDocument();
  });
});

// Cards #772 and #764: what can be done depends on the picked registrations.
describe('HajjRegistrationsPage selection', () => {
  const BOUGHT = listRow({
    id: 'reg-2',
    registrationNumber: 'HAJ-2027-05-0002',
    status: 'package_bought',
    detailsState: 'not_requested',
  });
  const pick = (number: string) =>
    screen.getByRole('checkbox', { name: `Selecteer aanmelding ${number}` });
  const action = (name: string) => screen.getByRole('button', { name });

  it('counts per action how many of the picked ones it is for', async () => {
    loaded(result({ rows: [ROW, BOUGHT], total: 2 }));
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(pick('HAJ-2027-05-0001'));

    expect(screen.getByText('1 geselecteerd')).toBeInTheDocument();
    expect(action('Vraag pakket (1)')).toBeEnabled();
    expect(action('Vraag gegevens (0)')).toBeDisabled();
    expect(action('Omzetten naar reis (0)')).toBeDisabled();
    await userEvent.click(pick('HAJ-2027-05-0002'));
    expect(action('Vraag gegevens (1)')).toBeEnabled();
    await userEvent.click(action('Omzetten naar reis (1)'));
    expect(screen.getByText('Omzetten: reg-1,reg-2')).toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();
  });

  it('can still ask someone again who was asked before', async () => {
    loaded(result({ rows: [listRow({ packageCheckRequestedAt: '2026-12-02T09:00:00Z' })] }));
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(pick('HAJ-2027-05-0001'));

    expect(action('Vraag pakket (0)')).toBeEnabled();
  });

  it('picks the page and then everything the tab holds', async () => {
    loaded(result({ rows: [ROW, BOUGHT], total: 3 }));
    mocks.fetchAll.mockResolvedValue([ROW, BOUGHT, listRow({ id: 'reg-3' })]);
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Selecteer alle aanmeldingen op deze pagina' }),
    );
    expect(screen.getByText('2 geselecteerd')).toBeInTheDocument();
    await userEvent.click(action('Selecteer alle 3'));

    expect(await screen.findByText('3 geselecteerd')).toBeInTheDocument();
    expect(mocks.fetchAll).toHaveBeenCalledWith(expect.objectContaining({ view: 'active' }));
    await userEvent.click(action('Selectie wissen'));
    expect(pick('HAJ-2027-05-0001')).not.toBeChecked();
  });

  it('starts an empty selection when the list shows something else', async () => {
    loaded(result({ rows: [BOUGHT] }));
    const view = render(<HajjRegistrationsPage />, { wrapper });
    await userEvent.click(pick('HAJ-2027-05-0002'));

    mocks.searchParams.value = 'pagina=2';
    view.rerender(<HajjRegistrationsPage />);

    expect(pick('HAJ-2027-05-0002')).not.toBeChecked();
  });
});
