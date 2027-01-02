import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportError } from '@/lib/exports/export-errors';
import AirlineNamelistModal from '@/components/organizer/exports/AirlineNamelistModal';
import { buildAirlineNamelistRow } from '@/components/organizer/exports/TripExportRows';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ExportFlight } from '@/lib/exports/export-rows';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const checkMock = vi.hoisted(() => vi.fn());
const downloadMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/exports/airline-namelist-export', () => ({
  checkAirlineNamelist: checkMock,
  downloadAirlineNamelist: downloadMock,
}));

vi.mock('@/lib/exports/room-list-export', () => ({
  checkRoomList: vi.fn(),
  downloadRoomList: vi.fn(),
}));
// The room list modal reads the trip; the real hook needs a Supabase project.
vi.mock('@/hooks/queries/useTrips', () => ({ useTrip: vi.fn() }));

const outbound: ExportFlight = {
  id: 'flight-heen',
  flight_type: 'heen',
  leg_order: 1,
  departure_date: '2026-12-05',
  flight_number: 'KL537',
  airline: 'KLM',
  departure_airport: 'AMS',
  arrival_airport: 'JED',
};
const inbound: ExportFlight = {
  ...outbound,
  id: 'flight-terug',
  flight_type: 'terug',
  departure_date: '2026-12-15',
  flight_number: 'KL538',
  departure_airport: 'JED',
  arrival_airport: 'AMS',
};

const cleanCheck = {
  file_name: '5 december - Mekka.xlsx',
  city: 'Mekka',
  pilgrim_count: 4,
  guide_count: 2,
  extra_baggage_count: 1,
  warning_count: 0,
  pilgrim_warnings: [],
  trip_warnings: [],
};
const warningCheck = {
  ...cleanCheck,
  warning_count: 2,
  pilgrim_warnings: [
    {
      pilgrim_id: 'p1',
      name: 'Fatima Jansen',
      warnings: [
        { type: 'missing_passport_number', message: 'Paspoortnummer ontbreekt.' },
        { type: 'missing_gender', message: 'Geslacht ontbreekt.' },
      ],
    },
  ],
  trip_warnings: [{ type: 'city_undetermined', message: 'Stad kon niet bepaald worden.' }],
};

function renderModal(flights: ExportFlight[]) {
  render(<AirlineNamelistModal tripId="trip-1" flights={flights} isOpen onClose={vi.fn()} />, {
    wrapper,
  });
}

beforeEach(() => {
  checkMock.mockReset();
  downloadMock.mockReset();
});

describe('airline namelist row', () => {
  it('is disabled without flights, then without pilgrims', () => {
    expect(buildAirlineNamelistRow({ tripId: 't', flights: [], pilgrimCount: 5 })).toMatchObject({
      disabledReason: 'Voeg eerst een vlucht toe aan deze reis.',
      buttonLabel: 'Namelist exporteren',
    });
    expect(
      buildAirlineNamelistRow({ tripId: 't', flights: [outbound], pilgrimCount: 0 }).disabledReason,
    ).toBe('Nog geen pelgrims op deze reis.');
  });
});

describe('AirlineNamelistModal', () => {
  it('preselects the only flight', () => {
    renderModal([outbound]);
    expect(screen.getByRole('radio')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Controleren' })).toBeEnabled();
  });

  it('requires a choice when there are two flights', async () => {
    renderModal([outbound, inbound]);
    expect(screen.getByRole('button', { name: 'Controleren' })).toBeDisabled();
    await userEvent.click(screen.getByRole('radio', { name: /Terugvlucht/ }));
    expect(screen.getByRole('button', { name: 'Controleren' })).toBeEnabled();
  });

  it('exports directly when the check has no warnings', async () => {
    checkMock.mockResolvedValue(cleanCheck);
    downloadMock.mockResolvedValue('5 december - Mekka.xlsx');
    renderModal([outbound]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    expect(
      await screen.findByText('Geen waarschuwingen. De namelist is klaar.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Exporteren' }));

    expect(await screen.findByText(/5 december - Mekka.xlsx is gedownload/)).toBeInTheDocument();
    expect(downloadMock).toHaveBeenCalledWith(
      { tripId: 'trip-1', tripFlightId: 'flight-heen' },
      '5 december - Mekka.xlsx',
    );
  });

  it('counts the begeleiders apart and names the ones with a warning (card #876)', async () => {
    const warnings = [{ type: 'missing_passport_number', message: 'Paspoortnummer ontbreekt.' }];
    checkMock.mockResolvedValue({
      ...cleanCheck,
      warning_count: 2,
      pilgrim_warnings: [
        { pilgrim_id: null, guide_id: 'g1', name: 'Yassin Bakkali', warnings },
        { pilgrim_id: null, guide_id: 'g2', name: 'Bilal Amrani', warnings },
      ],
    });
    renderModal([outbound]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    expect((await screen.findByText('Aantal pelgrims')).nextSibling).toHaveTextContent('4');
    expect(screen.getByText('Aantal begeleiders').nextSibling).toHaveTextContent('2');
    expect(screen.getByText('Yassin Bakkali')).toBeInTheDocument();
    expect(screen.getByText('Bilal Amrani')).toBeInTheDocument();
  });

  it('groups warnings per pilgrim and gates export on the checkbox', async () => {
    checkMock.mockResolvedValue(warningCheck);
    downloadMock.mockResolvedValue('5 december - Mekka.xlsx');
    renderModal([outbound]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    expect(await screen.findByText('Fatima Jansen')).toBeInTheDocument();
    expect(screen.getByText('Paspoortnummer ontbreekt.')).toBeInTheDocument();
    expect(screen.getByText('Geslacht ontbreekt.')).toBeInTheDocument();
    expect(screen.getByText('Stad kon niet bepaald worden.')).toBeInTheDocument();

    const exportButton = screen.getByRole('button', { name: 'Toch exporteren' });
    expect(exportButton).toBeDisabled();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik heb de waarschuwingen gezien' }),
    );
    expect(exportButton).toBeEnabled();
    await userEvent.click(exportButton);
    await waitFor(() => expect(downloadMock).toHaveBeenCalledTimes(1));
  });

  it('shows access copy for a 403 and never the raw error message', async () => {
    checkMock.mockRejectedValue(new ExportError('forbidden'));
    renderModal([outbound]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/geen toegang/);
  });

  it('shows generic copy for an unexpected failure during export', async () => {
    checkMock.mockResolvedValue(cleanCheck);
    downloadMock.mockRejectedValue(new Error('internal stack trace'));
    renderModal([outbound]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('De export is mislukt. Probeer het opnieuw.');
    expect(alert).not.toHaveTextContent('stack trace');
  });
});
