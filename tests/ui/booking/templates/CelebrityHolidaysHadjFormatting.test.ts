import { describe, expect, it } from 'vitest';

import {
  formatEuro,
  formatRoomTypeName,
} from '@/components/booking/templates/CelebrityHolidaysHadjUi';

describe('CelebrityHolidaysHadj template formatting helpers', () => {
  describe('formatEuro', () => {
    it('prints whole amounts without decimals or thousands separators', () => {
      expect(formatEuro(2675)).toBe('2675');
      expect(formatEuro(0)).toBe('0');
    });

    it('pads a fractional amount to two decimals with a comma', () => {
      expect(formatEuro(881.7)).toBe('881,70');
      expect(formatEuro(12.345)).toBe('12,35');
    });

    it('drops decimals that round away to a whole amount', () => {
      expect(formatEuro(99.999)).toBe('100');
    });
  });

  describe('formatRoomTypeName', () => {
    it('expands the database "N-persoons" convention to the card label', () => {
      expect(formatRoomTypeName('1-persoons')).toBe('1 Persoonskamer');
      expect(formatRoomTypeName('2 persoons')).toBe('2 Persoonskamer');
      expect(formatRoomTypeName('3-persoonskamer')).toBe('3 Persoonskamer');
    });

    it('uses the lowercase summary-panel spelling on request', () => {
      expect(formatRoomTypeName('1-persoons', 'plain')).toBe('1 persoonskamer');
    });

    it('leaves non-matching names untouched and falls back for empty ones', () => {
      expect(formatRoomTypeName('Suite')).toBe('Suite');
      expect(formatRoomTypeName(undefined)).toBe('Kamer');
    });
  });
});
