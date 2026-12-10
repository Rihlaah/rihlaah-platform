import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import HajjSeasonsPage from '@/components/hajj/seasons/HajjSeasonsPage';

import type { HajjSeasonListItem } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: the seasons of the organisation, newest first, with what a person needs to decide.

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/components/layout/OrganizerHeader', () => ({ default: () => null }));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({ useHajjSeasonList: () => mocks.query() }));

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
});

describe('HajjSeasonsPage', () => {
  it('lists each season with its facts', () => {
    mocks.query.mockReturnValue({ data: [DRAFT, PUBLISHED], isPending: false, error: null });

    render(<HajjSeasonsPage />);

    const draftRow = screen.getByRole('listitem', { name: 'Hadj mei 2027' });
    expect(within(draftRow).getByText(/1448/)).toBeInTheDocument();
    expect(within(draftRow).getByText('1 mei – 25 mei 2027')).toBeInTheDocument();
    expect(within(draftRow).getByText('Concept')).toBeInTheDocument();
    expect(within(draftRow).getByText('Vanaf 10 april 2027 18:00')).toBeInTheDocument();
    expect(within(draftRow).getByText('4 aanmeldingen')).toBeInTheDocument();
    expect(screen.getByText('1 aanmelding')).toBeInTheDocument();
  });

  it('links Bewerken to the edit page and Voorbeeld to the public page in a new tab', () => {
    mocks.query.mockReturnValue({ data: [DRAFT], isPending: false, error: null });

    render(<HajjSeasonsPage />);

    expect(screen.getByRole('link', { name: 'Bewerken' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/s2',
    );
    const preview = screen.getByRole('link', { name: 'Voorbeeld' });
    expect(preview).toHaveAttribute('href', '/hadj/umrah/hadj-mei-2027');
    expect(preview).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: 'Openen' })).toBeNull();
  });

  it('offers Openen with the public address for a published season', () => {
    mocks.query.mockReturnValue({ data: [PUBLISHED], isPending: false, error: null });

    render(<HajjSeasonsPage />);

    const open = screen.getByRole('link', { name: 'Openen' });
    expect(open).toHaveAttribute('href', ADDRESSES.rihlaahUrl);
    expect(open).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: 'Voorbeeld' })).toBeNull();
  });

  it('has a Nieuw seizoen button and an empty state without seasons', () => {
    mocks.query.mockReturnValue({ data: [], isPending: false, error: null });

    render(<HajjSeasonsPage />);

    expect(screen.getByRole('link', { name: 'Nieuw seizoen' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/nieuw',
    );
    expect(screen.getByText('Er is nog geen seizoen.')).toBeInTheDocument();
  });

  it('shows the normal not-found when the module is off', () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjSeasonApiError(404),
    });

    expect(() => render(<HajjSeasonsPage />)).toThrow('NEXT_NOT_FOUND');
  });

  it('shows an error line when the seasons cannot be read', () => {
    mocks.query.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjSeasonApiError(500),
    });

    render(<HajjSeasonsPage />);

    expect(screen.getByRole('alert')).toBeInTheDocument();
  });
});
