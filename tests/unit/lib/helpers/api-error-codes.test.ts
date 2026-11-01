import { describe, expect, it, vi } from 'vitest';

import { API_ERROR_CODES, apiErrorCode, isApiErrorCode } from '@/lib/helpers/api-error';

const HTTP_CONFLICT = 409;
const HTTP_TOO_MANY_REQUESTS = 429;

describe('apiErrorCode (card #297, #449)', () => {
  it('answers { code, error } with the status and Dutch sentence of the table', async () => {
    const response = apiErrorCode('DISCOUNT_EXPIRED');

    expect(response.status).toBe(HTTP_CONFLICT);
    expect(await response.json()).toEqual({
      code: 'DISCOUNT_EXPIRED',
      error: 'Deze kortingscode is verlopen.',
    });
  });

  it('adds extra fields and headers without letting them override code or error', async () => {
    const response = apiErrorCode('RATE_LIMITED', {
      message: 'Te veel verzoeken. Probeer het over 30 seconden opnieuw.',
      extra: { code: 'HIJACK', retry_after_seconds: 30 },
      headers: { 'Retry-After': '30' },
    });

    expect(response.status).toBe(HTTP_TOO_MANY_REQUESTS);
    expect(response.headers.get('Retry-After')).toBe('30');
    expect(await response.json()).toEqual({
      code: 'RATE_LIMITED',
      error: 'Te veel verzoeken. Probeer het over 30 seconden opnieuw.',
      retry_after_seconds: 30,
    });
  });

  it('logs the underlying error server-side but never returns it', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = apiErrorCode('INTERNAL', { error: new Error('db password wrong') });

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(await response.json())).not.toContain('db password');
    consoleError.mockRestore();
  });

  it('recognizes only codes from the table', () => {
    expect(isApiErrorCode('TRIP_SOLD_OUT')).toBe(true);
    expect(isApiErrorCode('toString')).toBe(false);
    expect(isApiErrorCode('SOMETHING_ELSE')).toBe(false);
    expect(API_ERROR_CODES.INTERNAL.message).toBe(
      'Er is een fout opgetreden. Probeer het later opnieuw.',
    );
  });
});
