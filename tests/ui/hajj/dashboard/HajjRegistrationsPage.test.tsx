import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import HajjRegistrationsPage from '@/components/hajj/dashboard/HajjRegistrationsPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type {
  HajjDashboardSeason,
  HajjRegistrationListResult,
  HajjRegistrationListRow,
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
vi.mock('@/components/hajj/package-request/HajjBulkPackageRequest', () => ({
  default: ({ seasonSlug, step }: { seasonSlug: string; step: string }) => (
    <button>
      Vragen {seasonSlug} {step}
    </button>
  ),
}));
vi.mock('@/components/hajj/conversion/HajjBulkConvert', () => ({
  default: ({ selectedIds }: { selectedIds: string[] }) => <p>Gekozen: {selectedIds.join(',')}</p>,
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

const ROW: HajjRegistrationListRow = {
  id: 'reg-1',
  registrationNumber: 'HAJ-2027-05-0001',
  name: 'Aisha Jansen',
  email: 'aisha@example.com',
  phone: '0612345678',
  companionCount: 2,
  hasPhoto: true,
  hasPassportCopy: false,
  createdAt: '2026-12-01T10:30:00Z',
  status: 'new',
  packageName: null,
  missing: [],
  changedByCustomer: false,
  packageCheckRequestedAt: null,
  packageReminderCount: 0,
  packageReportedAt: null,
  reportedPersonCount: null,
  detailsRequestedAt: null,
  detailsReminderCount: 0,
  detailsSubmittedAt: null,
  personCountMismatch: false,
  detailsState: null,
};

function result(overrides: Partial<HajjRegistrationListResult> = {}): HajjRegistrationListResult {
  return {
    seasons: [MAY],
    season: MAY,
    rows: [ROW],
    total: 1,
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
  it('shows one row per registration with the count and a link to the detail page', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('1 aanmelding')).toBeInTheDocument();
    const row = screen.getByRole('row', { name: /HAJ-2027-05-0001/ });
    expect(within(row).getByText('Aisha Jansen')).toBeInTheDocument();
    expect(within(row).getByText('aisha@example.com')).toBeInTheDocument();
    expect(within(row).getByText('Ja')).toBeInTheDocument();
    expect(within(row).getByText('Nee')).toBeInTheDocument();
    expect(within(row).getByText('01-12-2026 11:30')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'HAJ-2027-05-0001' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/registraties/reg-1',
    );
  });

  it('keeps a truncating name on one line, truncates the e-mail with a title, hides lesser columns on a phone', () => {
    loaded(result());

    render(<HajjRegistrationsPage />, { wrapper });

    const row = screen.getByText('Aisha Jansen').closest('tr') as HTMLElement;
    expect(screen.getByText('Aisha Jansen').closest('td')).toHaveClass('whitespace-nowrap');
    expect(within(row).getByTitle('aisha@example.com')).toHaveClass('truncate');
    expect(within(row).getByText('aisha@example.com').closest('td')).toHaveClass('hidden');
    expect(within(row).getByTitle('Aisha Jansen')).toHaveClass('truncate');
    expect(within(row).getByText('0612345678').closest('td')).toHaveClass('hidden');
    expect(within(row).getByText('Aisha Jansen').closest('td')).not.toHaveClass('hidden');
  });

  it('shows the plural count and the season name as plain text for a single season', () => {
    loaded(result({ total: 12 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('12 aanmeldingen')).toBeInTheDocument();
    expect(screen.getByText('Hadj mei 2027')).toBeInTheDocument();
    expect(screen.queryByLabelText('Seizoen')).not.toBeInTheDocument();
  });

  it('asks the query for the state in the URL', () => {
    mocks.searchParams.value = 'seizoen=hadj-juni-2026&q=aisha&pagina=2';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith({
      season: 'hadj-juni-2026',
      search: 'aisha',
      page: 2,
      status: null,
      packageReported: null,
      detailsState: null,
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

describe('HajjRegistrationsPage status filter (card #770)', () => {
  it('asks the query for the status in the URL', () => {
    mocks.searchParams.value = 'status=no_package';

    render(<HajjRegistrationsPage />, { wrapper });

    expect(mocks.query).toHaveBeenCalledWith(expect.objectContaining({ status: 'no_package' }));
    expect(screen.getByLabelText('Status')).toHaveValue('no_package');
  });

  it('puts the chosen status in the URL and drops the page', async () => {
    mocks.searchParams.value = 'seizoen=hadj-mei-2027&q=a&pagina=2';
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.selectOptions(screen.getByLabelText('Status'), 'cancelled');

    expect(mocks.push).toHaveBeenCalledWith(
      '/dashboard/organisator/hadj?seizoen=hadj-mei-2027&q=a&status=cancelled',
    );
  });

  it('keeps the status while searching and paging', () => {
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
});

describe('HajjRegistrationsPage steps (card #830)', () => {
  it('offers the request of each step', () => {
    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByText('Vragen hadj-mei-2027 package_check')).toBeInTheDocument();
    expect(screen.getByText('Vragen hadj-mei-2027 details')).toBeInTheDocument();
  });

  it('puts the filters of both steps in the URL and keeps the others', async () => {
    mocks.searchParams.value = 'status=package_bought&pakket=ja&pagina=2';
    render(<HajjRegistrationsPage />, { wrapper });

    expect(screen.getByLabelText('Pakket gemeld')).toHaveDisplayValue('Ja');
    await userEvent.selectOptions(screen.getByLabelText('Gegevens'), 'Ingediend');
    expect(mocks.push).toHaveBeenLastCalledWith(
      '/dashboard/organisator/hadj?status=package_bought&pakket=ja&gegevens=submitted',
    );
    await userEvent.selectOptions(screen.getByLabelText('Pakket gemeld'), 'Alle');
    expect(mocks.push).toHaveBeenLastCalledWith(
      '/dashboard/organisator/hadj?status=package_bought',
    );
  });

  it('says no registration matches the filters', () => {
    mocks.searchParams.value = 'gegevens=complete';
    loaded(result({ rows: [], total: 0 }));

    render(<HajjRegistrationsPage />, { wrapper });

    expect(
      screen.getByText('Er zijn geen aanmeldingen die bij deze filters passen.'),
    ).toBeInTheDocument();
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
    loaded(result({ rows: [], total: 0 }));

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

// Card #772: the registrations to convert are picked in the list.
describe('HajjRegistrationsPage selection', () => {
  const BOUGHT: HajjRegistrationListRow = {
    ...ROW,
    id: 'reg-2',
    registrationNumber: 'HAJ-2027-05-0002',
    status: 'package_bought',
  };
  const pick = (number: string) =>
    screen.getByRole('checkbox', { name: `Selecteer aanmelding ${number}` });

  it('selects only registrations with a bought package', async () => {
    loaded(result({ rows: [ROW, BOUGHT], total: 2 }));
    render(<HajjRegistrationsPage />, { wrapper });

    expect(pick('HAJ-2027-05-0001')).toBeDisabled();
    await userEvent.click(pick('HAJ-2027-05-0002'));

    expect(pick('HAJ-2027-05-0002')).toBeChecked();
    expect(pick('HAJ-2027-05-0001')).not.toBeChecked();
    expect(mocks.push).not.toHaveBeenCalled();
    await userEvent.click(pick('HAJ-2027-05-0002'));
    expect(pick('HAJ-2027-05-0002')).not.toBeChecked();
  });

  it('hands the picked registrations to the bulk conversion', async () => {
    loaded(result({ rows: [ROW, BOUGHT], total: 2 }));
    render(<HajjRegistrationsPage />, { wrapper });

    await userEvent.click(pick('HAJ-2027-05-0002'));

    expect(screen.getByText(`Gekozen: ${BOUGHT.id}`)).toBeInTheDocument();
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
