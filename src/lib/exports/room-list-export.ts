import { parseContentDispositionFileName } from './content-disposition';
import { downloadBlob } from './download-blob';
import { ExportError } from './export-errors';
import { postExportRequest } from './export-request';
import { normalizeSection, type RawRoomListSection, type RoomListSection } from './room-list-cards';

import type { ExportCheckWarnings, ExportWarning } from './export-warnings';

export type { RoomListCard, RoomListCardOccupant, RoomListSection } from './room-list-cards';

const ROOM_LIST_FUNCTION = 'export-room-list';

/** `'hotel_xml'` is the hotel's own rooming list (Excel); only some hotels have it. */
export type RoomListFormat = 'pdf' | 'hotel_xml';

export interface RoomListCheck extends ExportCheckWarnings {
  title: string;
  /** The hotel's own rooming list format, or null for a standard hotel. */
  hotel_format: 'hotel_xml' | null;
  file_name: string;
  has_occupied_rooms: boolean;
  room_count: number;
  pilgrim_count: number;
  /** Guides on the room list; `pilgrim_count` counts pilgrims only. Missing on older backends. */
  guide_count?: number;
  /** Card #869: app organizers on the room list, counted as the guides are. */
  organizer_count?: number;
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

function requestBody({ tripId, accommodationId, format }: RoomListRequest, mode: 'check' | 'file') {
  const body = { trip_id: tripId, accommodation_id: accommodationId, mode };
  return format ? { ...body, format } : body;
}

type RawRoomListCheck = Partial<Omit<RoomListCheck, 'sections'>> & {
  sections?: RawRoomListSection[];
};

const EMPTY_CHECK: RoomListCheck = {
  title: '',
  hotel_format: null,
  file_name: '',
  has_occupied_rooms: false,
  room_count: 0,
  pilgrim_count: 0,
  guide_count: 0,
  organizer_count: 0,
  dinner_count: 0,
  bedless_count: 0,
  warning_count: 0,
  sections: [],
  pilgrim_warnings: [],
  room_type_warnings: [],
  trip_warnings: [],
};

/** Room-type warnings are trip-level, so the shared warnings list shows them as such. */
function normalizeCheck(raw: RawRoomListCheck): RoomListCheck {
  const roomTypeWarnings = raw.room_type_warnings ?? [];
  return {
    ...EMPTY_CHECK,
    ...raw,
    sections: (raw.sections ?? []).map(normalizeSection),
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

/** Downloads the file of `request.format`; `fallbackFileName` is used without a header name. */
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
