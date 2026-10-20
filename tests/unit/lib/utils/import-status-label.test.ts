import { describe, expect, it } from 'vitest';

import { getImportStatusLabel } from '@/lib/utils/import-status-label';

describe('getImportStatusLabel', () => {
  it('translates every import status to Dutch', () => {
    expect(getImportStatusLabel('dry_run')).toBe('Proefimport');
    expect(getImportStatusLabel('succeeded')).toBe('Geslaagd');
    expect(getImportStatusLabel('partial')).toBe('Gedeeltelijk geslaagd');
    expect(getImportStatusLabel('failed')).toBe('Mislukt');
  });
});
