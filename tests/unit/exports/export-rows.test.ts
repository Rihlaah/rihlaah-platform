import { describe, expect, it } from 'vitest';

import {
  airlineNamelistDisabledReason,
  type ExportFlight,
  preselectedFlightId,
  sortFlightsForExport,
} from '@/lib/exports/export-rows';
import { canRunExport, exportButtonLabel, hasExportWarnings } from '@/lib/exports/export-warnings';

function flight(overrides: Partial<ExportFlight>): ExportFlight {
  return {
    id: 'f1',
    flight_type: 'heen',
    leg_order: 1,
    departure_date: '2026-12-05',
    flight_number: 'KL537',
    airline: 'KLM',
    departure_airport: 'AMS',
    arrival_airport: 'JED',
    ...overrides,
  };
}

describe('airlineNamelistDisabledReason', () => {
  it('asks for a flight first when the trip has none', () => {
    expect(airlineNamelistDisabledReason({ flightCount: 0, pilgrimCount: 3 })).toBe(
      'Voeg eerst een vlucht toe aan deze reis.',
    );
  });

  it('reports missing pilgrims when there are flights but nobody booked', () => {
    expect(airlineNamelistDisabledReason({ flightCount: 2, pilgrimCount: 0 })).toBe(
      'Nog geen pelgrims op deze reis.',
    );
  });

  it('shows the flight reason first when both are missing', () => {
    expect(airlineNamelistDisabledReason({ flightCount: 0, pilgrimCount: 0 })).toBe(
      'Voeg eerst een vlucht toe aan deze reis.',
    );
  });

  it('is enabled with flights and pilgrims', () => {
    expect(airlineNamelistDisabledReason({ flightCount: 1, pilgrimCount: 1 })).toBeNull();
  });
});

describe('preselectedFlightId', () => {
  it('preselects the only flight', () => {
    expect(preselectedFlightId([flight({ id: 'only' })])).toBe('only');
  });

  it('preselects nothing with two flights', () => {
    expect(preselectedFlightId([flight({ id: 'a' }), flight({ id: 'b' })])).toBeNull();
  });
});

describe('sortFlightsForExport', () => {
  it('lists outbound before return, then by date and leg', () => {
    const sorted = sortFlightsForExport([
      flight({ id: 'terug', flight_type: 'terug', departure_date: '2026-12-15' }),
      flight({ id: 'heen-2', leg_order: 2, departure_date: '2026-12-05' }),
      flight({ id: 'heen-1', leg_order: 1, departure_date: '2026-12-05' }),
    ]);
    expect(sorted.map((item) => item.id)).toEqual(['heen-1', 'heen-2', 'terug']);
  });
});

describe('export warning gating', () => {
  const noWarnings = { pilgrim_warnings: [], trip_warnings: [] };

  it('detects pilgrim and trip warnings', () => {
    expect(hasExportWarnings(noWarnings)).toBe(false);
    expect(
      hasExportWarnings({
        ...noWarnings,
        trip_warnings: [{ type: 'city_undetermined', message: 'x' }],
      }),
    ).toBe(true);
  });

  it('labels the button per warning state', () => {
    expect(exportButtonLabel(false)).toBe('Exporteren');
    expect(exportButtonLabel(true)).toBe('Toch exporteren');
  });

  it('requires the checkbox only when there are warnings', () => {
    expect(canRunExport(false, false)).toBe(true);
    expect(canRunExport(true, false)).toBe(false);
    expect(canRunExport(true, true)).toBe(true);
  });
});
