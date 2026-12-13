import { describe, expect, it } from 'vitest';

import {
  ExportError,
  exportErrorKindForStatus,
  exportErrorMessage,
} from '@/lib/exports/export-errors';

describe('exportErrorKindForStatus', () => {
  it.each([
    [401, 'unauthorized'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [422, 'no_rooms'],
    [400, 'unknown'],
    [500, 'unknown'],
  ])('maps %i to %s', (status, kind) => {
    expect(exportErrorKindForStatus(status)).toBe(kind);
  });
});

describe('exportErrorMessage', () => {
  it('shows access copy for a 403', () => {
    expect(exportErrorMessage(new ExportError('forbidden'))).toMatch(/geen toegang/);
  });

  it('never shows the raw message of an unexpected error', () => {
    const message = exportErrorMessage(new Error('relation "trip_flights" does not exist'));
    expect(message).toBe('De export is mislukt. Probeer het opnieuw.');
  });

  it('never shows non-error values', () => {
    expect(exportErrorMessage('boom')).toBe('De export is mislukt. Probeer het opnieuw.');
  });
});
