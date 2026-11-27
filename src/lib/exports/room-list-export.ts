import { parseContentDispositionFileName } from './content-disposition';
import { downloadBlob } from './download-blob';
import { ExportError } from './export-errors';
import { postExportRequest } from './export-request';

import type { ExportCheckWarnings, ExportWarning } from './export-warnings';

const ROOM_LIST_FUNCTION = 'export-room-list';

/** Card #628 adds `'hotel_xml'` here; the request body then carries it as `format`. */
export type RoomListFormat = 'pdf';

export interface RoomListSection {
  label: string;
  places: number;
  room_count: number;
  pilgrim_count: number;
}

export interface RoomListCheck extends ExportCheckWarnings {
  title: string;
  file_name: string;
  has_occupied_rooms: boolean;
  room_count: number;
  pilgrim_count: number;
  dinner_count: number;
  bedless_count: number;
  warning_count: number;
  sections: RoomListSection[];
  room_type_warnings: ExportWarning[];
}

export interface RoomListRequest {
  tripId: string;
  accommodationId: string;
  format?: RoomListFormat;
}

function requestBody({ tripId, accommodationId }: RoomListRequest, mode: 'check' | 'file') {
  return { trip_id: tripId, accommodation_id: accommodationId, mode };
}

type RawRoomListCheck = Partial<RoomListCheck>;

/** Room-type warnings are trip-level, so the shared warnings list shows them as such. */
function normalizeCheck(raw: RawRoomListCheck): RoomListCheck {
  const roomTypeWarnings = raw.room_type_warnings ?? [];
  return {
    title: raw.title ?? '',
    file_name: raw.file_name ?? '',
    has_occupied_rooms: raw.has_occupied_rooms ?? false,
    room_count: raw.room_count ?? 0,
    pilgrim_count: raw.pilgrim_count ?? 0,
    dinner_count: raw.dinner_count ?? 0,
    bedless_count: raw.bedless_count ?? 0,
    warning_count: raw.warning_count ?? 0,
    sections: raw.sections ?? [],
    pilgrim_warnings: raw.pilgrim_warnings ?? [],
    room_type_warnings: roomTypeWarnings,
    trip_warnings: roomTypeWarnings,
  };
}

export async function checkRoomList(request: RoomListRequest): Promise<RoomListCheck> {
  const response = await postExportRequest(ROOM_LIST_FUNCTION, requestBody(request, 'check'));
  try {
    return normalizeCheck((await response.json()) as RawRoomListCheck);
  } catch {
    throw new ExportError('unknown');
  }
}

/** Downloads the PDF; `fallbackFileName` is the check-mode `file_name`. */
export async function downloadRoomList(
  request: RoomListRequest,
  fallbackFileName: string,
): Promise<string> {
  const response = await postExportRequest(ROOM_LIST_FUNCTION, requestBody(request, 'file'));
  const fileName =
    parseContentDispositionFileName(response.headers.get('Content-Disposition')) ??
    fallbackFileName;
  downloadBlob(await response.blob(), fileName);
  return fileName;
}
