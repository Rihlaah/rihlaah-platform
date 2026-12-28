import React from 'react';

import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { intlWrapper } from '../../stubs/intl-wrapper';
import { FIXED_TODAY, makeRow, withQueryClient } from './visa-board-fixtures';

import type { VisaBoardRow } from '@/lib/types/visa-board';
import type { ReactElement } from 'react';

import VisumbordPage from '@/app/dashboard/organisator/visumbord/page';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const mocks = vi.hoisted(() => ({
  rows: [] as unknown[],
  mutateAsync: vi.fn(),
  searchParams: new URLSearchParams(),
  toastRenderers: [] as ((id: string) => unknown)[],
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/dashboard/organisator/visumbord',
  useSearchParams: () => mocks.searchParams,
}));
vi.mock('sonner', () => ({
  toast: {
    custom: (render: (id: string) => unknown) => mocks.toastRenderers.push(render),
    dismiss: vi.fn(),
  },
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/components/layout/OrganizerHeader', () => ({
  default: () => <div data-testid="organizer-header-stub" />,
}));
vi.mock('@/components/documents/SecureDocumentViewButton', () => ({
  default: ({ children }: { children: React.ReactNode }) => <button>{children}</button>,
}));
vi.mock('@/hooks/queries/useCurrentUser', () => ({
  useCurrentUser: () => ({ data: { organization_id: 'org-1', role: ['organizer'] } }),
}));
vi.mock('@/hooks/queries/useVisaBoard', () => ({
  useVisaBoard: () => ({ data: mocks.rows, isPending: false, isError: false }),
  useSetTripPilgrimVisaStatus: () => ({ mutateAsync: mocks.mutateAsync }),
}));
vi.mock('@/hooks/queries/usePilgrimVisas', () => ({
  usePilgrimVisas: () => ({ data: [], isPending: false }),
}));
vi.mock('@/hooks/queries/usePilgrims', () => ({
  usePilgrimDocuments: () => ({ data: [] }),
}));

const SOON = {
  trip_id: 'trip-soon',
  trip_name: 'Umrah Maart',
  trip_start_date: '2026-03-18',
  trip_end_date: '2026-03-28',
};

const p01 = makeRow({ ...SOON, trip_pilgrim_id: 'tp-01', first_name: 'P01', last_name: 'Een' });
const p02 = makeRow({
  ...SOON,
  trip_pilgrim_id: 'tp-02',
  first_name: 'P02',
  last_name: 'Twee',
  visa_status: 'requested',
  board_column: 'requested',
  visa_requested_at: '2026-03-08T10:00:00Z',
});
const p03 = makeRow({
  ...SOON,
  trip_pilgrim_id: 'tp-03',
  first_name: 'P03',
  last_name: 'Drie',
  visa_status: 'approved',
  board_column: 'approved',
  linked_visa_id: 'v-3',
  linked_visa_expiry_date: '2026-06-01',
  linked_visa_document_id: 'doc-3',
});
const p04 = makeRow({
  trip_pilgrim_id: 'tp-04',
  first_name: 'P04',
  last_name: 'Vier',
  hint_code: 'candidate_visa',
  candidate_visa_id: 'v-4',
  candidate_visa_expiry_date: '2026-07-01',
});
const p05 = makeRow({ trip_pilgrim_id: 'tp-05', first_name: 'P05', last_name: 'Vijf' });

const ALL_ROWS: VisaBoardRow[] = [p04, p05, p01, p02, p03];

function renderPage() {
  return render(withQueryClient(<VisumbordPage />), { wrapper });
}

function section(name: string) {
  return screen.getByRole('region', { name });
}

async function openMenuItem(pilgrimName: string, item: string) {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: `Acties voor ${pilgrimName}` }));
  await user.click(screen.getByRole('menuitem', { name: item }));
}

async function clickLastUndo() {
  const renderToast = mocks.toastRenderers.at(-1) as (id: string) => ReactElement;
  render(renderToast('toast-1'), { wrapper });
  await act(async () => {
    screen.getByRole('button', { name: 'Ongedaan maken' }).click();
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FIXED_TODAY);
  mocks.rows = ALL_ROWS;
  mocks.searchParams = new URLSearchParams();
  mocks.toastRenderers.length = 0;
  mocks.mutateAsync.mockReset().mockResolvedValue(null);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Visumbord page', () => {
  it('renders one section per trip in departure order with counts and progress', () => {
    renderPage();
    const headings = screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent);
    expect(headings).toEqual(['Umrah Maart', 'Umrah Mei']);
    const soon = section('Umrah Maart');
    expect(within(soon).getByTestId('trip-summary')).toHaveTextContent(
      '1 aan te vragen · 1 aangevraagd · 1 goedgekeurd',
    );
    expect(within(soon).getByText('33% goedgekeurd')).toBeInTheDocument();
    expect(within(soon).getByRole('progressbar')).toHaveAttribute('aria-valuenow', '33');
    expect(within(soon).getByText('vertrekt over 8 dagen')).toBeInTheDocument();
  });

  it('marks the urgent trip and expands only the first trip by default', () => {
    renderPage();
    expect(
      within(section('Umrah Maart')).getByText(
        'Vertrekt binnen 14 dagen — 2 pelgrims nog niet goedgekeurd',
      ),
    ).toBeInTheDocument();
    expect(within(section('Umrah Mei')).queryByText(/Vertrekt binnen/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Inklappen: Umrah Maart' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Uitklappen: Umrah Mei' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('expands the ?trip= section', () => {
    mocks.searchParams = new URLSearchParams('trip=trip-later');
    renderPage();
    expect(screen.getByRole('button', { name: 'Inklappen: Umrah Mei' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('P04 Vier')).toBeInTheDocument();
  });

  it('moves a card to Aangevraagd from the menu and undoes it', async () => {
    renderPage();
    await openMenuItem('P01 Een', 'Zet op aangevraagd');
    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-01',
      status: 'requested',
      expectedStatus: 'to_request',
    });
    await clickLastUndo();
    expect(mocks.mutateAsync).toHaveBeenLastCalledWith({
      tripPilgrimId: 'tp-01',
      status: 'to_request',
      expectedStatus: 'requested',
    });
  });

  it('passes the linked visa when undoing a move of an approved card', async () => {
    renderPage();
    await openMenuItem('P03 Drie', 'Zet op aan te vragen');
    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-03',
      status: 'to_request',
      expectedStatus: 'approved',
    });
    await clickLastUndo();
    expect(mocks.mutateAsync).toHaveBeenLastCalledWith({
      tripPilgrimId: 'tp-03',
      status: 'approved',
      expectedStatus: 'to_request',
      visaId: 'v-3',
    });
  });

  it('opens the approve dialog from "Goedkeuren…" without saving', async () => {
    renderPage();
    await openMenuItem('P01 Een', 'Goedkeuren…');
    expect(screen.getByText('Visum goedkeuren')).toBeInTheDocument();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
  });

  it('confirms a rejection before saving it', async () => {
    renderPage();
    await openMenuItem('P01 Een', 'Markeer als afgewezen');
    expect(
      screen.getByText('Weet je zeker dat je het visum van P01 Een als afgewezen wilt markeren?'),
    ).toBeInTheDocument();
    expect(mocks.mutateAsync).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Afwijzen' }));
    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-01',
      status: 'rejected',
      expectedStatus: 'to_request',
    });
  });

  it('requests every open card of a trip with "Alles aanvragen"', async () => {
    renderPage();
    await userEvent
      .setup()
      .click(within(section('Umrah Maart')).getByRole('button', { name: 'Alles aanvragen' }));
    expect(mocks.mutateAsync).toHaveBeenCalledTimes(1);
    expect(mocks.mutateAsync).toHaveBeenCalledWith({
      tripPilgrimId: 'tp-01',
      status: 'requested',
      expectedStatus: 'to_request',
    });
  });

  it('shows the empty state when there are no upcoming trips', () => {
    mocks.rows = [];
    renderPage();
    expect(screen.getByText('Er zijn geen geplande reizen')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Naar reizen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/reizen',
    );
  });

  it('filters on attention cards and keeps empty trip sections', async () => {
    mocks.searchParams = new URLSearchParams('trip=trip-later');
    renderPage();
    await userEvent.setup().click(screen.getByRole('switch', { name: 'Alleen aandachtspunten' }));
    expect(screen.getByRole('switch', { name: 'Alleen aandachtspunten' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByText('P04 Vier')).toBeInTheDocument();
    expect(screen.queryByText('P05 Vijf')).not.toBeInTheDocument();
    expect(within(section('Umrah Maart')).getByText('Geen pelgrims gevonden')).toBeInTheDocument();
  });

  it('filters cards by name search', async () => {
    renderPage();
    await userEvent.setup().type(screen.getByPlaceholderText('Zoek pelgrim…'), 'p02');
    expect(screen.getByText('P02 Twee')).toBeInTheDocument();
    expect(screen.queryByText('P01 Een')).not.toBeInTheDocument();
  });
});
