import { describe, expect, it } from 'vitest';

import { readLastActivity } from '@/lib/auth/session-limits/browser-activity';
import {
  ACTIVITY_WRITE_INTERVAL_MS,
  isIdle,
  isWriteDue,
} from '@/lib/auth/session-limits/idle-check';
import { IDLE_LIMIT_MS } from '@/lib/auth/session-limits/limits';

const NOW = 1_800_000_000_000;

describe('isIdle', () => {
  it('is idle only past the idle limit, and never for unknown activity', () => {
    expect(isIdle(NOW - IDLE_LIMIT_MS, NOW)).toBe(false);
    expect(isIdle(NOW - IDLE_LIMIT_MS - 1, NOW)).toBe(true);
    expect(isIdle(null, NOW)).toBe(false);
  });
});

describe('isWriteDue', () => {
  it('writes the first time, then at most once per interval', () => {
    expect(isWriteDue(null, NOW)).toBe(true);
    expect(isWriteDue(NOW - ACTIVITY_WRITE_INTERVAL_MS + 1, NOW)).toBe(false);
    expect(isWriteDue(NOW - ACTIVITY_WRITE_INTERVAL_MS, NOW)).toBe(true);
  });
});

describe('readLastActivity', () => {
  it('finds the cookie among others and ignores a look-alike name', () => {
    const header = `a=1; rihlaah_last_activity_x=5; rihlaah_last_activity=${NOW}; b=2`;
    expect(readLastActivity(header)).toBe(NOW);
  });

  it('is null when the cookie is absent or malformed', () => {
    expect(readLastActivity('a=1')).toBeNull();
    expect(readLastActivity('rihlaah_last_activity=oops')).toBeNull();
  });
});
