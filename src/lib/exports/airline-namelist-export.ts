import { parseContentDispositionFileName } from './content-disposition';
import { downloadBlob } from './download-blob';
import { ExportError } from './export-errors';
import { postExportRequest } from './export-request';

import type { ExportCheckWarnings } from './export-warnings';

const AIRLINE_NAMELIST_FUNCTION = 'export-airline-namelist';

export interface AirlineNamelistCheck extends ExportCheckWarnings {
  file_name: string;
  city: string | null;
  pilgrim_count: number;
  /** Begeleiders of the trip, on the list below the pilgrims (card #876). */
  guide_count: number;
  extra_baggage_count: number;
  warning_count: number;
}

interface AirlineNamelistRequest {
  tripId: string;
  tripFlightId: string;
}

function requestBody({ tripId, tripFlightId }: AirlineNamelistRequest, mode: 'check' | 'file') {
  return { trip_id: tripId, trip_flight_id: tripFlightId, mode };
}

export async function checkAirlineNamelist(
  request: AirlineNamelistRequest,
): Promise<AirlineNamelistCheck> {
  const response = await postExportRequest(
    AIRLINE_NAMELIST_FUNCTION,
    requestBody(request, 'check'),
  );
  try {
    const check = (await response.json()) as AirlineNamelistCheck;
    return {
      ...check,
      guide_count: check.guide_count ?? 0,
      pilgrim_warnings: check.pilgrim_warnings ?? [],
      trip_warnings: check.trip_warnings ?? [],
    };
  } catch {
    throw new ExportError('unknown');
  }
}

/** Downloads the xlsx; `fallbackFileName` is the check-mode `file_name`. */
export async function downloadAirlineNamelist(
  request: AirlineNamelistRequest,
  fallbackFileName: string,
): Promise<string> {
  const response = await postExportRequest(AIRLINE_NAMELIST_FUNCTION, requestBody(request, 'file'));
  const fileName =
    parseContentDispositionFileName(response.headers.get('Content-Disposition')) ??
    fallbackFileName;
  downloadBlob(await response.blob(), fileName);
  return fileName;
}
