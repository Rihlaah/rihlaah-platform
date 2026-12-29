import { describe, expect, it } from 'vitest';

import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';

const FALLBACK = 'Er is een fout opgetreden bij het toevoegen.';

describe('describeAccountCreationRefusal', () => {
  it('shows the two Dutch refusals the server marks with a code', () => {
    const limit = { code: 'ORGANIZER_LIMIT_REACHED', error: 'Limiet bereikt.' };
    const duplicate = { code: 'DUPLICATE_IN_ORGANIZATION', error: 'Bestaat al.' };
    expect(describeAccountCreationRefusal({ status: 409, body: limit }, FALLBACK)).toBe(
      'Limiet bereikt.',
    );
    expect(describeAccountCreationRefusal({ status: 409, body: duplicate }, FALLBACK)).toBe(
      'Bestaat al.',
    );
  });

  it('shows why a disabled app takes no new people (card #819)', () => {
    const body = { code: 'APP_DISABLED', error: 'De app is uitgeschakeld.' };
    expect(describeAccountCreationRefusal({ status: 409, body }, FALLBACK)).toBe(body.error);
  });

  it('turns English or database text into the fallback', () => {
    expect(
      describeAccountCreationRefusal(
        { status: 400, body: { error: 'Invalid request data' } },
        FALLBACK,
      ),
    ).toBe(FALLBACK);
    expect(
      describeAccountCreationRefusal({ status: 403, body: { error: 'Forbidden' } }, FALLBACK),
    ).toBe(FALLBACK);
    expect(describeAccountCreationRefusal({ status: 500, body: {} }, FALLBACK)).toBe(FALLBACK);
  });

  it('names the rate limit in Dutch', () => {
    expect(describeAccountCreationRefusal({ status: 429, body: { error: 'x' } }, FALLBACK)).toBe(
      'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    );
  });
});
