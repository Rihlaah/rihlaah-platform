import type { RoomListCheck, RoomListFormat } from './room-list-export';

export const ROOM_LIST_FORMAT_LABELS: Record<RoomListFormat, string> = {
  pdf: 'Kamerindeling (PDF)',
  hotel_xml: 'Roominglist hotel (Excel)',
};

const FORMAT_ORDER: RoomListFormat[] = ['pdf', 'hotel_xml'];

/** File name used when the function sends no Content-Disposition name for the Excel. */
export const HOTEL_XML_FALLBACK_FILE_NAME = 'ROOMINGLIST.xlsx';

/** The formats offered for an accommodation: the PDF, plus the Excel for hotels that have one. */
export function availableFormats(check: RoomListCheck | null): RoomListFormat[] {
  return check?.hotel_format === 'hotel_xml' ? ['pdf', 'hotel_xml'] : ['pdf'];
}

export function fallbackFileName(format: RoomListFormat, check: RoomListCheck | null): string {
  return format === 'pdf' ? (check?.file_name ?? '') : HOTEL_XML_FALLBACK_FILE_NAME;
}

/** Toggles a format; the last remaining one can never be switched off. */
export function toggleFormat(selected: RoomListFormat[], format: RoomListFormat): RoomListFormat[] {
  const next = selected.includes(format)
    ? selected.filter((entry) => entry !== format)
    : [...selected, format];
  if (next.length === 0) {
    return selected;
  }
  return FORMAT_ORDER.filter((entry) => next.includes(entry));
}
