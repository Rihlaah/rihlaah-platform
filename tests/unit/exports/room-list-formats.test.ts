import { describe, expect, it } from 'vitest';

import {
  availableFormats,
  fallbackFileName,
  HOTEL_XML_FALLBACK_FILE_NAME,
  toggleFormat,
} from '@/lib/exports/room-list-formats';

import type { RoomListCheck } from '@/lib/exports/room-list-export';

const standard = { hotel_format: null, file_name: 'Kamerindeling.pdf' } as RoomListCheck;
const hotel = { hotel_format: 'hotel_xml', file_name: 'Kamerindeling.pdf' } as RoomListCheck;

describe('room list formats', () => {
  it('offers the Excel only for hotel_xml hotels', () => {
    expect(availableFormats(standard)).toEqual(['pdf']);
    expect(availableFormats(hotel)).toEqual(['pdf', 'hotel_xml']);
    expect(availableFormats(null)).toEqual(['pdf']);
  });

  it('toggles a format but never the last one off', () => {
    expect(toggleFormat(['pdf', 'hotel_xml'], 'pdf')).toEqual(['hotel_xml']);
    expect(toggleFormat(['hotel_xml'], 'hotel_xml')).toEqual(['hotel_xml']);
    expect(toggleFormat(['hotel_xml'], 'pdf')).toEqual(['pdf', 'hotel_xml']);
  });

  it('falls back to the check name for the PDF only', () => {
    expect(fallbackFileName('pdf', hotel)).toBe('Kamerindeling.pdf');
    expect(fallbackFileName('hotel_xml', hotel)).toBe(HOTEL_XML_FALLBACK_FILE_NAME);
  });
});
