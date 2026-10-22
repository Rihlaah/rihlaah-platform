import { afterEach, describe, expect, it, vi } from 'vitest';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';

const INTERNAL_STATUS = 500;
const UNAUTHORIZED_STATUS = 401;

describe('apiError logging (card #319)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('logs the underlying error with name, message, context and booking id', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stripeError = new Error('No such account: acct_123');
    stripeError.name = 'StripeInvalidRequestError';

    apiError(API_ERRORS.INTERNAL, INTERNAL_STATUS, {
      error: stripeError,
      context: 'booking/checkout',
      bookingId: 'booking-1',
    });

    expect(consoleError).toHaveBeenCalledTimes(1);
    const [label, details] = consoleError.mock.calls[0] as [string, Record<string, unknown>];
    expect(label).toContain('[api-error]');
    expect(details).toMatchObject({
      status: INTERNAL_STATUS,
      context: 'booking/checkout',
      bookingId: 'booking-1',
      name: 'StripeInvalidRequestError',
      message: 'No such account: acct_123',
    });
  });

  it('never leaks the underlying error to the client', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const response = apiError(API_ERRORS.INTERNAL, INTERNAL_STATUS, {
      error: new Error('secret db detail'),
      context: 'booking/checkout',
    });

    expect(await response.json()).toEqual({ error: API_ERRORS.INTERNAL });
  });

  it('logs non-Error throwables too', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    apiError(API_ERRORS.INTERNAL, INTERNAL_STATUS, { error: 'boom' });

    const details = consoleError.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(details.message).toBe('boom');
  });

  it('does not log when no error is passed', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    apiError(API_ERRORS.UNAUTHORIZED, UNAUTHORIZED_STATUS);

    expect(consoleError).not.toHaveBeenCalled();
  });
});
