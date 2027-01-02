import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExportError } from '@/lib/exports/export-errors';
import RoomListModal from '@/components/organizer/exports/RoomListModal';
import { buildRoomListRow } from '@/components/organizer/exports/TripExportRows';

import { intlWrapper } from '../../stubs/intl-wrapper';

import type { ExportAccommodation } from '@/lib/exports/export-rows';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const checkMock = vi.hoisted(() => vi.fn());
const downloadMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/exports/room-list-export', () => ({
  checkRoomList: checkMock,
  downloadRoomList: downloadMock,
}));

// The rooms block reads the trip; the real hook needs a Supabase project.
vi.mock('@/hooks/queries/useTrips', () => ({ useTrip: vi.fn() }));

vi.mock('@/lib/exports/airline-namelist-export', () => ({
  checkAirlineNamelist: vi.fn(),
  downloadAirlineNamelist: vi.fn(),
}));

const medina: ExportAccommodation = {
  id: 'acc-medina',
  hotel_name: 'Anwar',
  city: 'Medina',
  check_in_date: '2026-12-05',
  check_out_date: '2026-12-10',
  hasRoomAssignment: true,
};
const mekka: ExportAccommodation = {
  ...medina,
  id: 'acc-mekka',
  hotel_name: 'Hilton',
  city: 'Mekka',
  check_in_date: '2026-12-10',
  check_out_date: '2026-12-15',
};
const empty: ExportAccommodation = {
  ...medina,
  id: 'acc-empty',
  hotel_name: 'Leeg Hotel',
  city: 'Jeddah',
  check_in_date: '2026-12-15',
  hasRoomAssignment: false,
};

function cleanCheck(city: string) {
  return {
    title: `Kamerindeling - ${city}`,
    file_name: `Kamerindeling - ${city}.pdf`,
    has_occupied_rooms: true,
    room_count: 33,
    pilgrim_count: 64,
    dinner_count: 60,
    bedless_count: 2,
    warning_count: 0,
    sections: [
      { label: '2PK', places: 2, room_count: 31, pilgrim_count: 62 },
      { label: '1PK', places: 1, room_count: 2, pilgrim_count: 2 },
    ],
    pilgrim_warnings: [],
    trip_warnings: [],
    room_type_warnings: [],
    hotel_format: null as 'hotel_xml' | null,
  };
}

function hotelXmlCheck(city: string) {
  return { ...cleanCheck(city), hotel_format: 'hotel_xml' as const };
}

const EXCEL_NAME = 'ROOMINGLIST 10-12 TILL 15-12.xlsx';

/** Echoes the fallback name, except the Excel which takes the function's name. */
function downloadByFormat(request: { format: string }, fallbackFileName: string) {
  return Promise.resolve(request.format === 'hotel_xml' ? EXCEL_NAME : fallbackFileName);
}

const warningCheck = {
  ...cleanCheck('Mekka'),
  warning_count: 1,
  pilgrim_warnings: [
    {
      pilgrim_id: 'p1',
      name: 'Fatima Jansen',
      warnings: [{ type: 'no_room_in_accommodation', message: 'Heeft geen kamer.' }],
    },
  ],
};

function checkByAccommodation(
  map: Record<string, ReturnType<typeof cleanCheck> | Error>,
): (request: { accommodationId: string }) => Promise<unknown> {
  return async ({ accommodationId }) => {
    const result = map[accommodationId];
    if (result instanceof Error) {
      throw result;
    }
    return result;
  };
}

function renderModal(accommodations: ExportAccommodation[]) {
  render(
    <RoomListModal tripId="trip-1" accommodations={accommodations} isOpen onClose={vi.fn()} />,
    { wrapper },
  );
}

beforeEach(() => {
  checkMock.mockReset();
  downloadMock.mockReset();
  downloadMock.mockImplementation(async (_request, fileName: string) => fileName);
});

describe('room list row', () => {
  it('has the card copy and enables with an assigned accommodation', () => {
    const row = buildRoomListRow({ tripId: 't', accommodations: [medina] });
    expect(row).toMatchObject({
      title: 'Kamerindeling',
      description: 'Kamerlijst per accommodatie voor het hotel.',
      buttonLabel: 'Kamerindeling exporteren',
      disabledReason: null,
    });
  });

  it('is disabled without accommodations, then without a room assignment', () => {
    expect(buildRoomListRow({ tripId: 't', accommodations: [] }).disabledReason).toBe(
      'Voeg eerst een accommodatie toe aan deze reis.',
    );
    expect(buildRoomListRow({ tripId: 't', accommodations: [empty] }).disabledReason).toBe(
      'Maak eerst een kamerindeling.',
    );
  });
});

describe('RoomListModal step 1', () => {
  it('checks assigned accommodations and disables the one without assignment', () => {
    renderModal([empty, mekka, medina]);
    const boxes = screen.getAllByRole('checkbox');
    expect(boxes).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: /Anwar - Medina/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Hilton - Mekka/ })).toBeChecked();
    const disabled = screen.getByRole('checkbox', { name: /Leeg Hotel/ });
    expect(disabled).toBeDisabled();
    expect(disabled).not.toBeChecked();
    expect(screen.getByText('Nog geen kamerindeling')).toBeInTheDocument();
    expect(screen.getByText(/05-12-2026 t\/m 10-12-2026/)).toBeInTheDocument();
  });

  it('lists accommodations in check-in order', () => {
    renderModal([mekka, medina]);
    const [first, second] = screen.getAllByRole('checkbox');
    expect(first).toHaveAccessibleName(/Anwar/);
    expect(second).toHaveAccessibleName(/Hilton/);
  });

  it('needs at least one selected accommodation', async () => {
    renderModal([medina]);
    await userEvent.click(screen.getByRole('checkbox', { name: /Anwar/ }));
    expect(screen.getByRole('button', { name: 'Controleren' })).toBeDisabled();
  });
});

describe('RoomListModal check and export', () => {
  it('shows counts per accommodation and exports one PDF each, in order', async () => {
    checkMock.mockImplementation(
      checkByAccommodation({
        'acc-medina': cleanCheck('Medina'),
        'acc-mekka': cleanCheck('Mekka'),
      }),
    );
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    const card = await screen.findByTestId('room-list-entry-acc-medina');
    await within(card).findByText('2PK: 31 - 1PK: 2');
    expect(within(card).getByText('Aantal pelgrims').nextSibling).toHaveTextContent('64');
    expect(within(card).getByText('Met diner').nextSibling).toHaveTextContent('60');
    expect(within(card).getByText('Zonder bed').nextSibling).toHaveTextContent('2');
    expect(checkMock).toHaveBeenCalledWith(
      expect.objectContaining({ accommodationId: 'acc-mekka' }),
    );
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Exporteren' }));
    expect(await screen.findByText('Kamerindeling - Mekka.pdf is gedownload.')).toBeInTheDocument();
    expect(downloadMock.mock.calls.map(([request]) => request.accommodationId)).toEqual([
      'acc-medina',
      'acc-mekka',
    ]);
  });

  it('shows the guide count next to the pilgrim count when the room list holds guides', async () => {
    const withGuides = { ...cleanCheck('Medina'), guide_count: 2 };
    checkMock.mockImplementation(checkByAccommodation({ 'acc-medina': withGuides }));
    renderModal([medina]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    const card = await screen.findByTestId('room-list-entry-acc-medina');
    await within(card).findByText('Begeleiders');
    expect(within(card).getByText('Begeleiders').nextSibling).toHaveTextContent('2');
    expect(within(card).getByText('Aantal pelgrims').nextSibling).toHaveTextContent('64');
  });

  it('shows no guide count when the report has no guides or no guide_count', async () => {
    const withoutGuides = { ...cleanCheck('Medina'), guide_count: 0 };
    checkMock.mockImplementation(
      checkByAccommodation({ 'acc-medina': withoutGuides, 'acc-mekka': cleanCheck('Mekka') }),
    );
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    await screen.findByTestId('room-list-entry-acc-medina');
    await screen.findAllByText('Aantal pelgrims');
    expect(screen.queryByText('Begeleiders')).not.toBeInTheDocument();
  });

  it('counts the Organisator (app) persons apart, as the guides (#869)', async () => {
    const withStaff = { ...cleanCheck('Medina'), organizer_count: 1 };
    checkMock.mockImplementation(checkByAccommodation({ 'acc-medina': withStaff }));
    renderModal([medina]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    const card = await screen.findByTestId('room-list-entry-acc-medina');
    await within(card).findByText('Organisator (app)');
    expect(within(card).getByText('Organisator (app)').nextSibling).toHaveTextContent('1');
  });

  it('exports only the accommodation that stays checked', async () => {
    checkMock.mockImplementation(checkByAccommodation({ 'acc-mekka': cleanCheck('Mekka') }));
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('checkbox', { name: /Anwar/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    await screen.findByText('Kamerindeling - Mekka.pdf is gedownload.');
    expect(downloadMock).toHaveBeenCalledTimes(1);
  });

  it('groups warnings per pilgrim and gates export on the checkbox', async () => {
    checkMock.mockResolvedValue(warningCheck);
    renderModal([mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    expect(await screen.findByText('Fatima Jansen')).toBeInTheDocument();
    expect(screen.getByText('Heeft geen kamer.')).toBeInTheDocument();
    const exportButton = screen.getByRole('button', { name: 'Toch exporteren' });
    expect(exportButton).toBeDisabled();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik heb de waarschuwingen gezien' }),
    );
    expect(exportButton).toBeEnabled();
    await userEvent.click(exportButton);
    expect(await screen.findByText(/is gedownload/)).toBeInTheDocument();
  });
});

describe('RoomListModal per-accommodation errors', () => {
  it('shows a 403 as an access error and still exports the other accommodation', async () => {
    checkMock.mockImplementation(
      checkByAccommodation({
        'acc-medina': new ExportError('forbidden'),
        'acc-mekka': cleanCheck('Mekka'),
      }),
    );
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));

    const failed = await screen.findByTestId('room-list-entry-acc-medina');
    expect(await within(failed).findByRole('alert')).toHaveTextContent(/geen toegang/);
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    await screen.findByText('Kamerindeling - Mekka.pdf is gedownload.');
    expect(downloadMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a failed download retryable without blocking the other file', async () => {
    checkMock.mockImplementation(
      checkByAccommodation({
        'acc-medina': cleanCheck('Medina'),
        'acc-mekka': cleanCheck('Mekka'),
      }),
    );
    downloadMock
      .mockRejectedValueOnce(new ExportError('network'))
      .mockImplementation(async (_request, fileName: string) => fileName);
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));

    const failed = await screen.findByTestId('room-list-entry-acc-medina');
    expect(await within(failed).findByRole('alert')).toHaveTextContent(/Geen verbinding/);
    expect(await screen.findByText('Kamerindeling - Mekka.pdf is gedownload.')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    expect(
      await screen.findByText('Kamerindeling - Medina.pdf is gedownload.'),
    ).toBeInTheDocument();
  });

  it('treats an accommodation without occupied rooms as not exportable', async () => {
    checkMock.mockResolvedValue({ ...cleanCheck('Mekka'), has_occupied_rooms: false });
    renderModal([mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Nog geen kamerindeling');
    expect(screen.getByRole('button', { name: 'Exporteren' })).toBeDisabled();
  });
});

describe('RoomListModal hotel rooming list option', () => {
  beforeEach(() => {
    downloadMock.mockImplementation(downloadByFormat);
  });

  async function checkBoth() {
    checkMock.mockImplementation(
      checkByAccommodation({
        'acc-medina': cleanCheck('Medina'),
        'acc-mekka': hotelXmlCheck('Mekka'),
      }),
    );
    renderModal([medina, mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    return within(await screen.findByTestId('room-list-entry-acc-mekka'));
  }

  it('offers both files, checked, only for the hotel_xml accommodation', async () => {
    const hotel = await checkBoth();
    expect(await hotel.findByRole('checkbox', { name: 'Kamerindeling (PDF)' })).toBeChecked();
    expect(hotel.getByRole('checkbox', { name: 'Roominglist hotel (Excel)' })).toBeChecked();
    const standard = within(screen.getByTestId('room-list-entry-acc-medina'));
    expect(standard.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('downloads the PDF and the Excel with the function name', async () => {
    await checkBoth();
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    expect(await screen.findByText(`${EXCEL_NAME} is gedownload.`)).toBeInTheDocument();
    const formats = downloadMock.mock.calls.map(([request]) => [
      request.accommodationId,
      request.format,
    ]);
    expect(formats).toEqual([
      ['acc-medina', 'pdf'],
      ['acc-mekka', 'pdf'],
      ['acc-mekka', 'hotel_xml'],
    ]);
  });

  it('downloads only the Excel when the PDF is unchecked', async () => {
    const hotel = await checkBoth();
    await userEvent.click(await hotel.findByRole('checkbox', { name: 'Kamerindeling (PDF)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Exporteren' }));
    await screen.findByText(`${EXCEL_NAME} is gedownload.`);
    const hotelFormats = downloadMock.mock.calls
      .map(([request]) => request)
      .filter((request) => request.accommodationId === 'acc-mekka')
      .map((request) => request.format);
    expect(hotelFormats).toEqual(['hotel_xml']);
  });

  it('keeps the last checked file checked', async () => {
    const hotel = await checkBoth();
    await userEvent.click(await hotel.findByRole('checkbox', { name: 'Kamerindeling (PDF)' }));
    const excel = hotel.getByRole('checkbox', { name: 'Roominglist hotel (Excel)' });
    expect(excel).toBeChecked();
    expect(excel).toBeDisabled();
    await userEvent.click(excel);
    expect(excel).toBeChecked();
  });

  it('shows a failed Excel per file and retries only that file', async () => {
    downloadMock.mockImplementation(async (request, fallbackFileName: string) => {
      if (request.format === 'hotel_xml' && downloadMock.mock.calls.length <= 3) {
        throw new ExportError('network');
      }
      return downloadByFormat(request, fallbackFileName);
    });
    const hotel = await checkBoth();
    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));

    const alert = await hotel.findByRole('alert');
    expect(alert).toHaveTextContent(/Roominglist hotel \(Excel\): .*Geen verbinding/);
    expect(hotel.getByText('Kamerindeling - Mekka.pdf is gedownload.')).toBeInTheDocument();

    await userEvent.click(await screen.findByRole('button', { name: 'Exporteren' }));
    expect(await screen.findByText(`${EXCEL_NAME} is gedownload.`)).toBeInTheDocument();
    const mekkaPdfCalls = downloadMock.mock.calls.filter(
      ([request]) => request.accommodationId === 'acc-mekka' && request.format === 'pdf',
    );
    expect(mekkaPdfCalls).toHaveLength(1);
  });

  it('applies the warning acknowledgement to both files', async () => {
    checkMock.mockResolvedValue({ ...warningCheck, hotel_format: 'hotel_xml' });
    renderModal([mekka]);
    await userEvent.click(screen.getByRole('button', { name: 'Controleren' }));
    const exportButton = await screen.findByRole('button', { name: 'Toch exporteren' });
    expect(exportButton).toBeDisabled();
    await userEvent.click(
      screen.getByRole('checkbox', { name: 'Ik heb de waarschuwingen gezien' }),
    );
    await userEvent.click(exportButton);
    await screen.findByText(`${EXCEL_NAME} is gedownload.`);
    expect(downloadMock).toHaveBeenCalledTimes(2);
  });
});
