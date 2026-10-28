import { describe, expect, it } from 'vitest';

import { GENERIC_ERROR_MESSAGE, readBackendErrorMessage } from '@/lib/utils/backend-error-message';

describe('readBackendErrorMessage', () => {
  it('returns the Dutch error of a { code, error } body', async () => {
    const response = Response.json(
      { code: 'BOOKING_ALREADY_CANCELLED', error: 'Boeking is al geannuleerd.' },
      { status: 409 },
    );
    expect(await readBackendErrorMessage(response)).toBe('Boeking is al geannuleerd.');
  });

  it('falls back to the generic message for non-JSON or empty bodies', async () => {
    expect(await readBackendErrorMessage(new Response('boom', { status: 500 }))).toBe(
      GENERIC_ERROR_MESSAGE,
    );
    expect(await readBackendErrorMessage(Response.json({ code: 'X' }))).toBe(GENERIC_ERROR_MESSAGE);
  });
});
