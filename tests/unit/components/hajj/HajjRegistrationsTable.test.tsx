import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import HajjRegistrationsTable from '@/components/hajj/dashboard/HajjRegistrationsTable';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const push = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const ORIGINAL_TZ = process.env.TZ;

const ROW: HajjRegistrationListRow = {
  id: 'r-1',
  registrationNumber: 'HJ-0001',
  name: 'Jan Jansen',
  email: 'jan@example.com',
  phone: '0612345678',
  companionCount: 2,
  hasPhoto: true,
  hasPassportCopy: false,
  createdAt: '2026-12-01T10:00:00Z',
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

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

describe('HajjRegistrationsTable registration moment (card #681)', () => {
  it('shows the moment of each registration in the viewer zone without a zone label', () => {
    process.env.TZ = 'Asia/Riyadh';
    render(<HajjRegistrationsTable rows={[ROW]} />, { wrapper });

    const row = screen.getByText('HJ-0001').closest('tr') as HTMLElement;
    expect(within(row).getByText(/01-12-2026 13:00/)).toBeInTheDocument();
    expect(within(row).queryByLabelText(/tijdzone/)).not.toBeInTheDocument();
  });
});

function rowFor(overrides: Partial<HajjRegistrationListRow>) {
  render(<HajjRegistrationsTable rows={[{ ...ROW, ...overrides }]} />, { wrapper });
  return screen.getByText('HJ-0001').closest('tr') as HTMLElement;
}

describe('HajjRegistrationsTable status and progress (card #770)', () => {
  it.each([
    ['new', 'Nieuw'],
    ['package_bought', 'Pakket gekocht'],
    ['no_package', 'Geen pakket'],
    ['converted', 'Ingedeeld'],
    ['cancelled', 'Geannuleerd'],
  ] as const)('shows the status %s as %s', (status, label) => {
    expect(within(rowFor({ status })).getByText(label)).toBeInTheDocument();
  });

  it('shows the package name and a complete registration', () => {
    const row = rowFor({
      status: 'package_bought',
      packageName: 'Comfort',
      packageReportedAt: '2026-12-03T09:00:00Z',
    });

    expect(within(row).getByText('Comfort')).toBeInTheDocument();
    expect(within(row).getByText('Compleet')).toBeInTheDocument();
  });

  it('names what is missing, each thing once', () => {
    const row = rowFor({
      missing: [
        { code: 'PERSON_FIELD_MISSING', field: 'photo' },
        { code: 'PERSON_FIELD_MISSING', field: 'photo' },
        { code: 'ADDRESS_MISSING', field: 'city' },
      ],
    });

    expect(within(row).getByText('Pasfoto, Adres')).toBeInTheDocument();
  });

  it('shows the first two and counts the rest, with the whole list on hover', () => {
    const row = rowFor({
      missing: [
        { code: 'PACKAGE_MISSING', field: null },
        { code: 'NUSUK_REFERENCE_MISSING', field: null },
        { code: 'NUSUK_CONFIRMATION_MISSING', field: null },
        { code: 'PASSPORT_NOT_VALID', field: null },
      ],
    });

    expect(within(row).getByText('Pakket, Nusuk-referentie +2')).toBeInTheDocument();
    expect(
      within(row).getByTitle(/Nusuk-bevestiging, Paspoort niet lang genoeg geldig/),
    ).toBeInTheDocument();
  });

  it('never calls an unknown completeness complete', () => {
    const row = rowFor({ missing: null });

    expect(within(row).queryByText('Compleet')).not.toBeInTheDocument();
  });

  it('marks a registration the customer changed', () => {
    expect(
      within(rowFor({ changedByCustomer: true })).getByText('Gewijzigd door klant'),
    ).toBeInTheDocument();
  });

  it('has no change mark otherwise', () => {
    expect(within(rowFor({})).queryByText('Gewijzigd door klant')).not.toBeInTheDocument();
  });

  // Card #830: "Pakket gemeld" and "Gegevens".
  it('shows when the package was asked and how often it was reminded', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const row = rowFor({
      packageCheckRequestedAt: '2026-12-02T09:00:00Z',
      packageReminderCount: 2,
    });

    expect(within(row).getByText('Gevraagd')).toBeInTheDocument();
    expect(within(row).getByText('02-12-2026 10:00')).toBeInTheDocument();
    expect(within(row).getByText('2 herinneringen')).toBeInTheDocument();
  });

  it('shows the reported package with its number of persons and moment', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const row = rowFor({
      status: 'package_bought',
      packageName: 'Comfort',
      packageReportedAt: '2026-12-03T09:00:00Z',
      reportedPersonCount: 3,
      detailsState: 'not_requested',
    });

    expect(within(row).getByText('3 personen')).toBeInTheDocument();
    expect(within(row).getByText('03-12-2026 10:00')).toBeInTheDocument();
    expect(within(row).getByText('Niet gevraagd')).toBeInTheDocument();
    expect(within(row).queryByText('Aantal reizigers wijkt af')).not.toBeInTheDocument();
  });

  it('shows when the details came in, and that they hold another number of travellers', () => {
    process.env.TZ = 'Europe/Amsterdam';
    const row = rowFor({
      status: 'package_bought',
      detailsState: 'submitted',
      detailsSubmittedAt: '2026-12-05T14:15:00Z',
      personCountMismatch: true,
    });

    expect(within(row).getByText('Ingediend')).toBeInTheDocument();
    expect(within(row).getByText('05-12-2026 15:15')).toBeInTheDocument();
    expect(within(row).getByText('Aantal reizigers wijkt af')).toBeInTheDocument();
  });
});

describe('HajjRegistrationsTable selection for the conversion (card #772)', () => {
  const selectionOf = (picked: string[] = []) => ({
    isSelected: (id: string) => picked.includes(id),
    toggle: vi.fn(),
  });
  const checkbox = () =>
    screen.getByRole('checkbox', { name: 'Selecteer aanmelding HJ-0001' }) as HTMLInputElement;

  it('has no selection column unless the list offers one', () => {
    rowFor({ status: 'package_bought' });

    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it.each(['new', 'no_package', 'converted', 'cancelled'] as const)(
    'cannot select a registration with status %s',
    (status) => {
      render(<HajjRegistrationsTable rows={[{ ...ROW, status }]} selection={selectionOf()} />, {
        wrapper,
      });

      expect(checkbox()).toBeDisabled();
      expect(checkbox()).not.toBeChecked();
    },
  );

  it('selects a bought package without opening the registration', async () => {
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

    expect(selection.toggle).toHaveBeenCalledWith('r-1');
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
