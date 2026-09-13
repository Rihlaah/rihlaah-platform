import { describe, expect, it } from 'vitest';

import { API_ERRORS, apiError } from '@/lib/helpers/api-error';

// Phase 4 TODO: Add auth middleware integration tests after
// auth helpers are extracted into pure functions (Phase 5).

describe('API_ERRORS constants', () => {
  it('has an UNAUTHORIZED message', () => {
    expect(API_ERRORS.UNAUTHORIZED).toBe('Unauthorized');
  });

  it('has a RATE_LIMITED message matching "too many requests"', () => {
    expect(API_ERRORS.RATE_LIMITED).toMatch(/too many requests/i);
  });

  it('has an INTERNAL message', () => {
    expect(typeof API_ERRORS.INTERNAL).toBe('string');
    expect(API_ERRORS.INTERNAL.length).toBeGreaterThan(0);
  });
});

describe('apiError()', () => {
  it('returns the correct HTTP status code', async () => {
    expect(apiError('Bad request', 400).status).toBe(400);
  });

  it('returns JSON body with the error message', async () => {
    const body = await apiError('Unauthorized', 401).json();
    expect(body).toEqual({ error: 'Unauthorized' });
  });

  it('returns 500 for internal server errors', async () => {
    expect(apiError(API_ERRORS.INTERNAL, 500).status).toBe(500);
  });

  it('does not throw when an error option is passed', () => {
    expect(() => {
      apiError(API_ERRORS.INTERNAL, 500, { error: new Error('db timeout') });
    }).not.toThrow();
  });

  it('does not throw when error and context options are passed', () => {
    expect(() => {
      apiError(API_ERRORS.INTERNAL, 500, { error: new Error('db'), context: 'booking-create' });
    }).not.toThrow();
  });
});
