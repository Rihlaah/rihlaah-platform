import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import { EMPTY_SEASON_FORM_VALUES } from '@/lib/services/hajj-seasons/hajj-season-form-values';
import HajjSeasonFormPage from '@/components/hajj/seasons/HajjSeasonFormPage';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSeasonDetail } from '@/lib/services/hajj-seasons/hajj-season-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Card #683: create and edit page. The slug is never asked; on edit it is shown read-only with the
// public addresses; publishing sits behind its own panel.

const mocks = vi.hoisted(() => ({
  publicPagesState: vi.fn(),
  push: vi.fn(),
  detail: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  status: vi.fn(),
  remove: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push }),
  notFound: mocks.notFound,
}));
vi.mock('@/hooks/useDashboardGuard', () => ({ useDashboardGuard: () => undefined }));
vi.mock('@/hooks/queries/usePublicPagesState', () => ({
  usePublicPagesState: () => mocks.publicPagesState(),
}));
vi.mock('@/hooks/queries/useHajjSeasons', () => ({
  useHajjSeason: () => mocks.detail(),
  useCreateHajjSeason: () => ({ mutateAsync: mocks.create, isPending: false }),
  useUpdateHajjSeason: () => ({ mutateAsync: mocks.update, isPending: false }),
  useChangeHajjSeasonStatus: () => ({ mutateAsync: mocks.status, isPending: false }),
  useDeleteHajjSeason: () => ({ mutateAsync: mocks.remove, isPending: false }),
  useMailHajjPrices: () => ({ mutate: vi.fn(), isPending: false, data: undefined, error: null }),
}));

const VALUES = {
  ...EMPTY_SEASON_FORM_VALUES,
  label: 'Hadj 2027',
  hijriYear: '1448',
  expectedStartDate: '2027-05-01',
  expectedEndDate: '2027-05-25',
};
const SEASON: HajjSeasonDetail = {
  id: 's1',
  slug: 'hadj-mei-2027',
  name: 'Hadj mei 2027',
  status: 'draft',
  values: VALUES,
  registrationCount: 0,
  waitingForPrices: 0,
  addresses: {
    rihlaahPath: '/hadj/umrah/hadj-mei-2027',
    rihlaahUrl: 'https://book.rihlaah.com/hadj/umrah/hadj-mei-2027',
    ownUrl: 'https://product.celebrityhajj.nl/hadj/hadj-mei-2027',
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.publicPagesState.mockReturnValue('on');
  mocks.detail.mockReturnValue({ data: undefined, isPending: true, error: null });
});

describe('HajjSeasonFormPage, new season', () => {
  it('has no slug, no addresses and no publish panel, and opens the new season after saving', async () => {
    const user = userEvent.setup();
    mocks.create.mockResolvedValue(SEASON);
    render(<HajjSeasonFormPage seasonId={null} />, { wrapper });

    expect(screen.queryByText('hadj-mei-2027')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Publiceren' })).toBeNull();
    await user.type(screen.getByLabelText('Naam'), 'Hadj 2027');
    await user.type(screen.getByLabelText('Hijri-jaar'), '1448');
    await user.type(screen.getByLabelText('Verwachte begindatum'), '2027-05-01');
    await user.type(screen.getByLabelText('Verwachte einddatum'), '2027-05-25');
    await user.click(screen.getByRole('button', { name: 'Seizoen aanmaken' }));

    await waitFor(() => expect(mocks.create).toHaveBeenCalledWith(VALUES));
    expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/hadj/seizoenen/s1');
  });

  it('shows the message of a unique violation next to the Hijri year', async () => {
    const user = userEvent.setup();
    mocks.create.mockRejectedValue(
      new HajjSeasonApiError(422, 'Deze organisatie heeft al een seizoen voor dit Hijri-jaar.', {
        hijriYear: ['Deze organisatie heeft al een seizoen voor dit Hijri-jaar.'],
      }),
    );
    render(<HajjSeasonFormPage seasonId={null} />, { wrapper });
    await user.type(screen.getByLabelText('Naam'), 'Hadj 2027');
    await user.type(screen.getByLabelText('Hijri-jaar'), '1448');
    await user.type(screen.getByLabelText('Verwachte begindatum'), '2027-05-01');
    await user.type(screen.getByLabelText('Verwachte einddatum'), '2027-05-25');
    await user.click(screen.getByRole('button', { name: 'Seizoen aanmaken' }));

    expect(
      await screen.findAllByText('Deze organisatie heeft al een seizoen voor dit Hijri-jaar.'),
    ).not.toHaveLength(0);
    expect(mocks.push).not.toHaveBeenCalled();
  });
});

describe('HajjSeasonFormPage, existing season', () => {
  it('shows the slug read-only with the Rihlaah and the own address', () => {
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });

    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    expect(screen.getByText('hadj-mei-2027')).toBeInTheDocument();
    expect(screen.getByText(SEASON.addresses.rihlaahUrl as string)).toBeInTheDocument();
    expect(screen.getByText(SEASON.addresses.ownUrl as string)).toBeInTheDocument();
    expect(screen.queryByLabelText(/slug/i)).toBeNull();
  });

  // Card #756: a website on the site API has no Rihlaah page, so there is no address to show.
  it('shows a notice instead of the Rihlaah and the own address when the pages are off', () => {
    mocks.publicPagesState.mockReturnValue('off');
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });

    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    expect(screen.getByText(/geen Rihlaah-adres voor de hadj-pagina aan/)).toBeInTheDocument();
    expect(screen.getByText('hadj-mei-2027')).toBeInTheDocument();
    expect(screen.queryByText(SEASON.addresses.rihlaahUrl as string)).toBeNull();
    expect(screen.queryByText(SEASON.addresses.ownUrl as string)).toBeNull();
    expect(screen.queryByText('Rihlaah-adres')).toBeNull();
  });

  it('shows neither the addresses nor the notice until the server has answered', () => {
    mocks.publicPagesState.mockReturnValue('loading');
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });

    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    expect(screen.queryByText(SEASON.addresses.rihlaahUrl as string)).toBeNull();
    expect(screen.queryByText(/geen Rihlaah-adres/)).toBeNull();
  });

  it('shows the path only when no absolute address is known', () => {
    mocks.detail.mockReturnValue({
      data: { ...SEASON, addresses: { ...SEASON.addresses, rihlaahUrl: null, ownUrl: null } },
      isPending: false,
      error: null,
    });

    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    expect(screen.getByText('/hadj/umrah/hadj-mei-2027')).toBeInTheDocument();
  });

  it('saves the form with an update of this season', async () => {
    const user = userEvent.setup();
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });
    mocks.update.mockResolvedValue(SEASON);
    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Opslaan' }));

    await waitFor(() => expect(mocks.update).toHaveBeenCalledWith(VALUES));
    expect(await screen.findByText('Opgeslagen.')).toBeInTheDocument();
  });

  it('publishes through the panel after confirmation', async () => {
    const user = userEvent.setup();
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });
    mocks.status.mockResolvedValue({ ...SEASON, status: 'published' });
    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Publiceren' }));
    await user.click(screen.getByRole('button', { name: 'Ja, publiceren' }));

    await waitFor(() => expect(mocks.status).toHaveBeenCalledWith('publish'));
  });

  it('goes back to the list after deleting the season', async () => {
    const user = userEvent.setup();
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });
    mocks.remove.mockResolvedValue({ deleted: true });
    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Verwijderen' }));
    await user.click(screen.getByRole('button', { name: 'Ja, verwijderen' }));

    await waitFor(() =>
      expect(mocks.push).toHaveBeenCalledWith('/dashboard/organisator/hadj/seizoenen'),
    );
  });

  it('shows the message when the admin has no rights to publish', async () => {
    const user = userEvent.setup();
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });
    mocks.status.mockRejectedValue(
      new HajjSeasonApiError(403, 'U heeft geen rechten om seizoenen te wijzigen.'),
    );
    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    await user.click(screen.getByRole('button', { name: 'Publiceren' }));
    await user.click(screen.getByRole('button', { name: 'Ja, publiceren' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'U heeft geen rechten om seizoenen te wijzigen.',
    );
  });

  it('shows the normal not-found for an unknown season', () => {
    mocks.detail.mockReturnValue({
      data: undefined,
      isPending: false,
      error: new HajjSeasonApiError(404),
    });

    expect(() => render(<HajjSeasonFormPage seasonId="nope" />, { wrapper })).toThrow(
      'NEXT_NOT_FOUND',
    );
  });
});

// Card #765: an existing season has its own tabs.
describe('HajjSeasonFormPage, season tabs', () => {
  it('links the packages of an existing season', () => {
    mocks.detail.mockReturnValue({ data: SEASON, isPending: false, error: null });

    render(<HajjSeasonFormPage seasonId="s1" />, { wrapper });

    expect(screen.getByRole('link', { name: 'Seizoen' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Pakketten' })).toHaveAttribute(
      'href',
      '/dashboard/organisator/hadj/seizoenen/s1/pakketten',
    );
  });

  it('has no tabs before the season exists', () => {
    render(<HajjSeasonFormPage seasonId={null} />, { wrapper });

    expect(screen.queryByRole('link', { name: 'Pakketten' })).toBeNull();
  });
});
