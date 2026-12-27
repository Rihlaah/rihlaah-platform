import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import HajjRegistrationsTable from '@/components/hajj/dashboard/HajjRegistrationsTable';

import { listRow } from '../../../stubs/hajj-list-row';
import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjSelection } from '@/hooks/useHajjSelection';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const ORIGINAL_TZ = process.env.TZ;

const ROW = listRow({ id: 'r-1', registrationNumber: 'HJ-0001', name: 'Jan Jansen' });

function selectionOf(picked: string[] = []): HajjSelection {
  return {
    selected: [],
    isPageSelected: false,
    isSelected: (id: string) => picked.includes(id),
    toggle: vi.fn(),
    togglePage: vi.fn(),
    add: vi.fn(),
    clear: vi.fn(),
  };
}

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('HajjRegistrationsTable registration moment (card #681)', () => {
  it('shows the day of each registration in the viewer zone', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(
      <HajjRegistrationsTable
        rows={[{ ...ROW, createdAt: '2026-12-01T22:00:00Z' }]}
        selection={selectionOf()}
      />,
      { wrapper },
    );

    const row = screen.getByText('HJ-0001').closest('tr') as HTMLElement;
    expect(within(row).getByText('02-12-2026')).toBeInTheDocument();
  });
});

function rowFor(overrides: Partial<HajjRegistrationListRow>) {
  render(<HajjRegistrationsTable rows={[{ ...ROW, ...overrides }]} selection={selectionOf()} />, {
    wrapper,
  });
  return screen.getByText('HJ-0001').closest('tr') as HTMLElement;
}

describe('HajjRegistrationsTable status and progress (card #770)', () => {
  it.each([
    ['new', 'Nieuw'],
    ['package_bought', 'Pakket gekocht'],
    ['no_package', 'Geen pakket'],
    ['converted', 'Omgezet'],
    ['cancelled', 'Geannuleerd'],
  ] as const)('shows the status %s as %s', (status, label) => {
    expect(within(rowFor({ status })).getByText(label)).toBeInTheDocument();
  });

  it('says that a new registration waits for the customer once it was asked', () => {
    const row = rowFor({ packageCheckRequestedAt: '2026-12-02T09:00:00Z' });

    expect(within(row).getByText('Wacht op klant')).toBeInTheDocument();
  });

  it('shows the package and the number of travellers', () => {
    const row = rowFor({ status: 'package_bought', packageName: 'Comfort', travellerCount: 4 });

    expect(within(row).getByText('Comfort')).toBeInTheDocument();
    expect(within(row).getByRole('cell', { name: '4' })).toBeInTheDocument();
  });

  it('marks a registration the customer changed', () => {
    expect(
      within(rowFor({ changedByCustomer: true })).getByText('Gewijzigd door klant'),
    ).toBeInTheDocument();
  });

  it('has no change mark otherwise', () => {
    expect(within(rowFor({})).queryByText('Gewijzigd door klant')).not.toBeInTheDocument();
  });

  // Card #764: a bar of four steps with one line under it.
  it('counts what is filled in', () => {
    const row = rowFor({
      status: 'package_bought',
      detailsState: 'requested',
      detailsFilled: 4,
      detailsTotal: 7,
    });

    expect(within(row).getByRole('img', { name: 'Stap 2 van 4' })).toBeInTheDocument();
    expect(within(row).getByText('Gegevens gevraagd · 4 van 7 ingevuld')).toBeInTheDocument();
  });

  it('names nothing missing for a registration without a package', () => {
    const row = rowFor({ status: 'no_package', missing: [{ code: 'ADDRESS_MISSING', field: '' }] });

    expect(within(row).getByText('Klant heeft geen pakket')).toBeInTheDocument();
    expect(within(row).queryByText(/Adres/)).not.toBeInTheDocument();
  });

  it('opens the registration from anywhere in the row', async () => {
    push.mockClear();
    const row = rowFor({});

    await userEvent.click(within(row).getByText('Jan Jansen'));

    expect(push).toHaveBeenCalledWith('/dashboard/organisator/hadj/registraties/r-1');
  });
});

describe('HajjRegistrationsTable selection (cards #772 and #764)', () => {
  const checkbox = () =>
    screen.getByRole('checkbox', { name: 'Selecteer aanmelding HJ-0001' }) as HTMLInputElement;

  it.each(['converted', 'cancelled'] as const)(
    'cannot select a registration with status %s',
    (status) => {
      render(<HajjRegistrationsTable rows={[{ ...ROW, status }]} selection={selectionOf()} />, {
        wrapper,
      });

      expect(checkbox()).toBeDisabled();
      expect(checkbox()).not.toBeChecked();
    },
  );

  it('selects a row without opening the registration', async () => {
    const selection = selectionOf();
    push.mockClear();
    render(
      <HajjRegistrationsTable
        rows={[{ ...ROW, status: 'package_bought' }]}
        selection={selection}
      />,
      { wrapper },
    );

    await userEvent.click(checkbox());

    expect(selection.toggle).toHaveBeenCalledWith(expect.objectContaining({ id: 'r-1' }));
    expect(push).not.toHaveBeenCalled();
  });

  it('shows what is selected, and never an unselectable row as selected', () => {
    render(
      <HajjRegistrationsTable
        rows={[{ ...ROW, status: 'converted' }]}
        selection={selectionOf(['r-1'])}
      />,
      { wrapper },
    );

    expect(checkbox()).not.toBeChecked();
  });
});
