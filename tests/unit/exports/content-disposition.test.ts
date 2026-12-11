import { describe, expect, it } from 'vitest';

import { parseContentDispositionFileName } from '@/lib/exports/content-disposition';

describe('parseContentDispositionFileName', () => {
  it('prefers filename* (UTF-8 encoded) over the ascii filename', () => {
    const header =
      'attachment; filename="5 december - Mekka.xlsx"; filename*=UTF-8\'\'5%20december%20-%20Mekka.xlsx';
    expect(parseContentDispositionFileName(header)).toBe('5 december - Mekka.xlsx');
  });

  it('decodes non-ascii characters in filename*', () => {
    const header =
      'attachment; filename="Medina.xlsx"; filename*=UTF-8\'\'5%20mei%20-%20Medin%C3%A4.xlsx';
    expect(parseContentDispositionFileName(header)).toBe('5 mei - Medinä.xlsx');
  });

  it('falls back to the quoted filename', () => {
    expect(parseContentDispositionFileName('attachment; filename="lijst.xlsx"')).toBe('lijst.xlsx');
  });

  it('falls back to a bare filename', () => {
    expect(parseContentDispositionFileName('attachment; filename=lijst.xlsx')).toBe('lijst.xlsx');
  });

  it('falls back to the quoted name when filename* is malformed', () => {
    const header = 'attachment; filename="a.xlsx"; filename*=UTF-8\'\'%E0%A4%A';
    expect(parseContentDispositionFileName(header)).toBe('a.xlsx');
  });

  it('returns null for a missing or nameless header', () => {
    expect(parseContentDispositionFileName(null)).toBeNull();
    expect(parseContentDispositionFileName('attachment')).toBeNull();
  });
});
