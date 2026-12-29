import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjSeasonsPage from '@/components/hajj/seasons/HajjSeasonsPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSeasonListItem } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: the seasons of the organisation, newest first, with what a person needs to decide.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  publicPagesState: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({
  useHajjSeasonList: () => mocks.query(),
  useDeleteHajjSeason: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/queries/usePublicPagesState', () => ({
  usePublicPagesState: () => mocks.publicPagesState(),
}));

const ADDRESSES = {
  rihlaahPath: '/hadj/umrah/hadj-mei-2027',
  rihlaahUrl: 'https://book.rihlaah.com/hadj/umrah/hadj-mei-2027',
  ownUrl: null,
};
const DRAFT: HajjSeasonListItem = {
  id: 's2',
  slug: 'hadj-mei-2027',
  name: 'Hadj mei 2027',
  hijriYear: 1448,
  status: 'draft',
  startDate: '2027-05-01',
  endDate: '2027-05-25',
  registrationOpensAt: '2027-04-10T18:00',
  registrationClosesAt: null,
  registrationCount: 4,
  addresses: ADDRESSES,
};
const PUBLISHED: HajjSeasonListItem = {
  ...DRAFT,
  id: 's1',
  name: 'Hadj juni 2026',
  hijriYear: 1447,
  status: 'published',
  registrationOpensAt: null,
  registrationCount: 1,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.publicPagesState.mockReturnValue('on');
});

async function renderPage(locale: 'nl' | 'en' | 'ar' = 'nl') {
  return render(<HajjSeasonsPage />, { wrapper: await intlWrapper(locale) });
}

describe('HajjSeasonsPage', () => {
  it('lists each season with its facts', async () => {
    mocks.query.mockReturnValue({ data: [DRAFT, PUBLISHED], isPending: false, error: null });

    await renderPage();

    const draftRow = screen.getByRole('listitem', { name: 'Hadj mei 2027' });
    expect(within(draftRow).getByText(/1448/)).toBeInTheDocument();
    expect(within(draftRow).getByText('1 mei – 25 mei 2027')).toBeInTheDocument();
    expect(within(draftRow).getByText('Concept')).toBeInTheDocument();
    expect(within(draftRow).getByText('Vanaf 10 april 2027 18:00')).toBeInTheDocument();
    expect(within(draftRow).getByText('4 aanmeldingen')).toBeInTheDocument();
    expect(screen.getByText('1 aanmelding')).toBeInTheDocument();
    // Card #764: only a season that is not published can be deleted.
    expect(within(draftRow).getByRole('button', { name: 'Verwijderen' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Verwijderen' })).toHaveLength(1);
  });

  it('links Bewerken to the edit page and Voorbeeld to the public page in a new tab', async () => {
    mocks.query.mockReturnValue({ data: [DRAFT], isPending: false, error: null });

    await renderPage();

    expect(screen.getByRole('link', { name: 'Bewerken' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/s2',
    );
    const preview = screen.getByRole('link', { name: 'Voorbeeld' });
    expect(preview).toHaveAttribute('href', '/hadj/umrah/hadj-mei-2027');
    expect(preview).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: 'Openen' })).toBeNull();
  });

  it('offers Openen with the public address for a published season', async () => {
    mocks.query.mockReturnValue({ data: [PUBLISHED], isPending: false, error: null });

    await renderPage();

    const open = screen.getByRole('link', { name: 'Openen' });
    expect(open).toHaveAttribute('href', ADDRESSES.rihlaahUrl);
    expect(open).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: 'Voorbeeld' })).toBeNull();
  });

  // Card #756: a website on the site API has no Rihlaah page, so no link to it is offered.
  it.each(['off', 'loading'])(
    'offers neither Voorbeeld nor Openen while the public pages are %s',
    async (state) => {
      mocks.publicPagesState.mockReturnValue(state);
      mocks.query.mockReturnValue({ data: [DRAFT, PUBLISHED], isPending: false, error: null });

      await renderPage();

      expect(screen.queryByRole('link', { name: 'Voorbeeld' })).toBeNull();
      expect(screen.queryByRole('link', { name: 'Openen' })).toBeNull();
      expect(screen.getAllByRole('link', { name: 'Bewerken' })).toHaveLength(2);
    },
  );

  it('has a Nieuw seizoen button and an empty state without seasons', async () => {
    mocks.query.mockReturnValue({ data: [], isPending: false, error: null });

    await renderPage();

    expect(screen.getByRole('link', { name: 'Nieuw seizoen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/nieuw',
    );
    expect(screen.getByText('Er is nog geen seizoen.')).toBeInTheDocument();
  });

  it('shows the normal not-found when the module is off', async () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjSeasonApiError(404),
    });

    await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('shows an error line when the seasons cannot be read', async () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjSeasonApiError(500),
    });

    await renderPage();

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('speaks Arabic with Western digits and Arabic plurals (card #703)', async () => {
    mocks.query.mockReturnValue({ data: [DRAFT, PUBLISHED], isPending: false, error: null });

    await renderPage('ar');

    expect(screen.getByRole('heading', { name: 'المواسم' })).toBeInTheDocument();
    const draftRow = screen.getByRole('listitem', { name: 'Hadj mei 2027' });
    expect(within(draftRow).getByText('مسودة')).toBeInTheDocument();
    expect(within(draftRow).getByText('4 تسجيلات')).toBeInTheDocument();
    expect(within(draftRow).getByText('السنة الهجرية 1448')).toBeInTheDocument();
    expect(within(draftRow).getByRole('link', { name: 'تعديل' })).toBeInTheDocument();
    expect(draftRow.textContent).not.toMatch(/[\u0660-\u0669]/);
  });

  it('speaks English', async () => {
    mocks.query.mockReturnValue({ data: [PUBLISHED], isPending: false, error: null });

    await renderPage('en');

    expect(screen.getByRole('heading', { name: 'Seasons' })).toBeInTheDocument();
    expect(screen.getByText('1 registration')).toBeInTheDocument();
    expect(screen.getByText('Published')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open' })).toBeInTheDocument();
  });
});
