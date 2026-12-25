import { describe, expect, it } from 'vitest';

import {
  parseLastActivity,
  serializeLastActivityCookie,
} from '@/lib/auth/session-limits/activity-cookie';
import {
  ABSOLUTE_LIMIT_MS,
  IDLE_LIMIT_MS,
  sessionLimitVerdict,
} from '@/lib/auth/session-limits/limits';
import { signInTimeOfAccessToken } from '@/lib/auth/session-limits/sign-in-time';

const NOW = 1_800_000_000_000;

function tokenWith(claims: Record<string, unknown>): string {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256' })}.${encode(claims)}.signature`;
}

describe('limits', () => {
  it('is 8 hours idle and 7 days absolute', () => {
    expect(IDLE_LIMIT_MS).toBe(8 * 3600 * 1000);
    expect(ABSOLUTE_LIMIT_MS).toBe(7 * 24 * 3600 * 1000);
  });
});

describe('sessionLimitVerdict', () => {
  it('is ok for a recent sign-in and recent activity', () => {
    expect(
      sessionLimitVerdict({ signedInAt: NOW - 1000, lastActivityAt: NOW - 1000, now: NOW }),
    ).toBe('ok');
  });

  it('is ok exactly at the limits and idle just past the idle limit', () => {
    const signedInAt = NOW - 1000;
    expect(sessionLimitVerdict({ signedInAt, lastActivityAt: NOW - IDLE_LIMIT_MS, now: NOW })).toBe(
      'ok',
    );
    expect(
      sessionLimitVerdict({ signedInAt, lastActivityAt: NOW - IDLE_LIMIT_MS - 1, now: NOW }),
    ).toBe('idle');
  });

  it('is expired just past the absolute limit, even with fresh activity', () => {
    const signedInAt = NOW - ABSOLUTE_LIMIT_MS - 1;
    expect(sessionLimitVerdict({ signedInAt, lastActivityAt: NOW, now: NOW })).toBe('expired');
    expect(
      sessionLimitVerdict({ signedInAt: NOW - ABSOLUTE_LIMIT_MS, lastActivityAt: NOW, now: NOW }),
    ).toBe('ok');
  });

  it('prefers expired over idle when both apply', () => {
    const facts = {
      signedInAt: NOW - ABSOLUTE_LIMIT_MS - 1,
      lastActivityAt: NOW - IDLE_LIMIT_MS - 1,
      now: NOW,
    };
    expect(sessionLimitVerdict(facts)).toBe('expired');
  });

  it('never signs out on unknown times', () => {
    expect(sessionLimitVerdict({ signedInAt: null, lastActivityAt: null, now: NOW })).toBe('ok');
  });
});

describe('signInTimeOfAccessToken', () => {
  it('uses the earliest amr timestamp, in ms', () => {
    const amr = [
      { method: 'totp', timestamp: 1_800_000_500 },
      { method: 'password', timestamp: 1_800_000_100 },
    ];
    expect(signInTimeOfAccessToken(tokenWith({ amr }))).toBe(1_800_000_100_000);
  });

  it('is null without usable timestamps', () => {
    expect(signInTimeOfAccessToken(tokenWith({ amr: ['password'] }))).toBeNull();
    expect(signInTimeOfAccessToken(tokenWith({}))).toBeNull();
    expect(
      signInTimeOfAccessToken(tokenWith({ amr: [{ method: 'password', timestamp: 'x' }] })),
    ).toBeNull();
  });

  it('is null for a missing or malformed token', () => {
    expect(signInTimeOfAccessToken(undefined)).toBeNull();
    expect(signInTimeOfAccessToken('')).toBeNull();
    expect(signInTimeOfAccessToken('not-a-jwt')).toBeNull();
    expect(signInTimeOfAccessToken('a.%%%.c')).toBeNull();
  });
});

describe('parseLastActivity', () => {
  it('reads an epoch-ms value', () => {
    expect(parseLastActivity(String(NOW))).toBe(NOW);
  });

  it('rejects missing, empty, negative, decimal and non-numeric values', () => {
    for (const value of [undefined, null, '', '0', '-5', '1.5', 'abc', '12abc', '9'.repeat(20)]) {
      expect(parseLastActivity(value)).toBeNull();
    }
  });
});

describe('serializeLastActivityCookie', () => {
  it('writes a lax root cookie, secure only when asked', () => {
    expect(serializeLastActivityCookie(NOW, { secure: false })).toMatch(
      /^rihlaah_last_activity=1800000000000; Path=\/; SameSite=Lax; Max-Age=\d+$/,
    );
    expect(serializeLastActivityCookie(NOW, { secure: true })).toMatch(/; Secure$/);
  });
});
