import { describe, expect, it } from 'vitest';

import { translatorFor } from '@/lib/i18n/server/translator';
import { tripLimitMessage } from '@/lib/services/trip/trip-refusals';

import { resolveSubmitError } from '@/app/dashboard/organisator/reizen/nieuw/submit-error';
import { resolveTripDateError } from '@/app/dashboard/organisator/reizen/nieuw/trip-date-error';

// Card #703: the create-trip errors in the language of the reader.

const NOW = new Date('2026-12-14T10:00:00Z');
const MAX_TRIPS = 5;

describe('create-trip errors in English', () => {
  it('translates the banner texts and a Dutch server refusal', async () => {
    const translate = await translatorFor('en', 'trips.refusals');
    expect(resolveSubmitError('', translate)).toMatch(/^The trip could not be created\./);
    expect(
      resolveSubmitError('Er bestaat al een reis met deze naam. Kies een andere naam.', translate),
    ).toBe('A trip with this name already exists. Choose another name.');
    expect(resolveSubmitError('Database error: x', translate)).toBe(
      'Database error: Database error: x',
    );
    expect(resolveTripDateError('2026-01-01', NOW, translate)).toMatch(
      /^The end date is in the past\./,
    );
  });

  it('leaves an unknown server message as it is', async () => {
    const translate = await translatorFor('en', 'trips.refusals');
    expect(resolveSubmitError('Forbidden', translate)).toBe('Forbidden');
  });

  it('writes the trip limit in the language of the request', async () => {
    const translate = await translatorFor('ar', 'trips.list');
    expect(tripLimitMessage(MAX_TRIPS, translate)).toContain(String(MAX_TRIPS));
    expect(tripLimitMessage(MAX_TRIPS)).toMatch(/^Het maximum van 5 actieve reizen is bereikt\./);
    expect(tripLimitMessage(0)).toBe(
      'Geen actief abonnement gevonden. Neem contact op met uw accountmanager.',
    );
  });
});
