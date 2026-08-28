import { describe, expect, it } from 'vitest';

import { rateLimit } from '@/lib/helpers/rate-limit';

const RANDOM_STRING_BASE = 36;
const CREATE_USER_LIMIT = 10;
// 15 minutes, matching the create-user route's rateLimit() window.
const CREATE_USER_WINDOW_MS = 900000;
const SMALL_LIMIT = 5;
const SMALL_WINDOW_MS = 1000;
const SHORT_WINDOW_MS = 10;
const SHORT_WINDOW_MARGIN_MS = 5;

function uniqueKey(name: string): string {
  return `${name}-${Math.random().toString(RANDOM_STRING_BASE).slice(2)}`;
}

describe('rateLimit', () => {
  it('allows requests up to the limit and blocks the next one', () => {
    const key = uniqueKey('create-user');

    for (let i = 0; i < CREATE_USER_LIMIT; i++) {
      expect(rateLimit(key, CREATE_USER_LIMIT, CREATE_USER_WINDOW_MS)).toEqual({
        success: true,
        remaining: CREATE_USER_LIMIT - 1 - i,
      });
    }

    expect(rateLimit(key, CREATE_USER_LIMIT, CREATE_USER_WINDOW_MS)).toEqual({
      success: false,
      remaining: 0,
    });
  });

  it('tracks each key independently', () => {
    const keyA = uniqueKey('key-a');
    const keyB = uniqueKey('key-b');

    for (let i = 0; i < SMALL_LIMIT; i++) {
      expect(rateLimit(keyA, SMALL_LIMIT, SMALL_WINDOW_MS).success).toBe(true);
    }
    expect(rateLimit(keyA, SMALL_LIMIT, SMALL_WINDOW_MS).success).toBe(false);

    // A different key has its own independent bucket.
    expect(rateLimit(keyB, SMALL_LIMIT, SMALL_WINDOW_MS)).toEqual({
      success: true,
      remaining: SMALL_LIMIT - 1,
    });
  });

  it('resets the count once the window has elapsed', async () => {
    const key = uniqueKey('short-window');
    const singleRequestLimit = 1;

    expect(rateLimit(key, singleRequestLimit, SHORT_WINDOW_MS).success).toBe(true);
    expect(rateLimit(key, singleRequestLimit, SHORT_WINDOW_MS).success).toBe(false);

    await new Promise((resolve) => setTimeout(resolve, SHORT_WINDOW_MS + SHORT_WINDOW_MARGIN_MS));

    expect(rateLimit(key, singleRequestLimit, SHORT_WINDOW_MS)).toEqual({
      success: true,
      remaining: 0,
    });
  });
});
