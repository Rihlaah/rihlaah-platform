import { describe, expect, it } from 'vitest';

import {
  documentTypeLabel,
  normalizeDocumentType,
  PILGRIM_DOCUMENT_TYPE_OPTIONS,
} from '@/lib/passport-photo/document-types';

describe('pilgrim document types', () => {
  it('offers Pasfoto next to the existing types', () => {
    expect(PILGRIM_DOCUMENT_TYPE_OPTIONS.map((option) => option.label)).toEqual([
      'Paspoort',
      'Visum',
      'Certificaat',
      'Verzekering',
      'Overig',
      'Pasfoto',
    ]);
  });

  it('normalizes like the database and labels in Dutch', () => {
    expect(normalizeDocumentType(' Pasfoto ')).toBe('pasfoto');
    expect(normalizeDocumentType('paspoort')).toBe('passport');
    expect(documentTypeLabel('pasfoto')).toBe('Pasfoto');
    expect(documentTypeLabel('passport')).toBe('Paspoort');
    expect(documentTypeLabel(null)).toBe('—');
  });
});
