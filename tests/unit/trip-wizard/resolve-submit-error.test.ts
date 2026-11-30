import { describe, expect, it } from 'vitest';

import { resolveSubmitError } from '@/app/dashboard/organisator/reizen/nieuw/submit-error';

const GENERIC =
  'De reis kon niet worden aangemaakt. Probeer het opnieuw. Blijft het misgaan, neem dan contact op met support.';

describe('resolveSubmitError', () => {
  it('falls back to the generic Dutch banner when the message is empty', () => {
    expect(resolveSubmitError('')).toBe(GENERIC);
  });

  it('falls back to the generic banner when the message is the opaque fetch fallback', () => {
    expect(resolveSubmitError('Failed to create trip')).toBe(GENERIC);
  });

  it('never shows the opaque server text "Internal server error"', () => {
    expect(resolveSubmitError('Internal server error')).toBe(GENERIC);
  });

  it('passes through the duplicate-name 409 sentence verbatim', () => {
    const serverMessage = 'Er bestaat al een reis met deze naam. Kies een andere naam.';
    expect(resolveSubmitError(serverMessage)).toBe(serverMessage);
  });

  it('maps duplicate-key Postgres errors to a trip_code-specific message', () => {
    const dbMessage = 'duplicate key value violates unique constraint "trips_trip_code_key"';
    expect(resolveSubmitError(dbMessage)).toBe(
      'Er bestaat al een reis met deze trip_code. Probeer het opnieuw.',
    );
  });

  it('prefixes other database errors with "Database fout:"', () => {
    const dbMessage = 'Database error: connection refused';
    expect(resolveSubmitError(dbMessage)).toBe(`Database fout: ${dbMessage}`);
  });

  it('passes through the subscription-missing 403 message verbatim', () => {
    const serverMessage = 'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.';
    expect(resolveSubmitError(serverMessage)).toBe(serverMessage);
  });

  it('passes through the role-denied 403 message verbatim', () => {
    const serverMessage = 'Unauthorized - Organizer access required';
    expect(resolveSubmitError(serverMessage)).toBe(serverMessage);
  });

  it('passes through the cross-org 403 message verbatim', () => {
    const serverMessage = 'Forbidden - Cannot create trips for other organizations';
    expect(resolveSubmitError(serverMessage)).toBe(serverMessage);
  });
});
