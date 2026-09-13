import { describe, expect, it, vi } from 'vitest';

import {
  classifyPassportUpdateToken,
  parsePassportUpdateError,
  PassportUpdateError,
} from '@/lib/repositories/passport/passport-update-token-repository';

import type { PassportUpdateTokenRecord } from '@/lib/repositories/passport/passport-update-token-repository';

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: vi.fn(() => {
    throw new Error('Supabase must not be touched by the pure helpers');
  }),
}));

const NOW = new Date('2026-09-13T12:00:00.000Z');

function buildRecord(
  overrides: Partial<PassportUpdateTokenRecord> = {},
): PassportUpdateTokenRecord {
  return {
    id: 'token-row-1',
    pilgrim_id: 'pilgrim-1',
    trip_id: 'trip-1',
    token: 'a1b2c3d4e5f60718293a4b5c6d7e8f901a2b3c4d5e6f7081',
    expires_at: '2026-09-20T12:00:00.000Z',
    used_at: null,
    revoked_at: null,
    created_at: '2026-09-13T10:00:00.000Z',
    ...overrides,
  };
}

describe('parsePassportUpdateError', () => {
  const codes = [
    'TOKEN_NOT_FOUND',
    'TOKEN_REVOKED',
    'TOKEN_ALREADY_USED',
    'TOKEN_EXPIRED',
    'PASSPORT_NUMBER_REQUIRED',
    'PASSPORT_EXPIRY_REQUIRED',
    'PASSPORT_STILL_INSUFFICIENT',
  ] as const;

  it.each(codes)('maps the RPC message %s onto the matching code', (code) => {
    const parsed = parsePassportUpdateError({ message: code });

    expect(parsed).toBeInstanceOf(PassportUpdateError);
    expect(parsed.code).toBe(code);
  });

  it('recognises a code that Postgres wrapped in a longer message', () => {
    const parsed = parsePassportUpdateError({ message: 'ERROR:  TOKEN_EXPIRED (SQLSTATE P0001)' });

    expect(parsed.code).toBe('TOKEN_EXPIRED');
  });

  it('falls back to UNKNOWN for an unrecognised message', () => {
    expect(parsePassportUpdateError({ message: 'connection reset' }).code).toBe('UNKNOWN');
    expect(parsePassportUpdateError(null).code).toBe('UNKNOWN');
    expect(parsePassportUpdateError(undefined).code).toBe('UNKNOWN');
  });

  it('parses the failing trips from details when the passport is still insufficient', () => {
    const failingTrips = [
      {
        trip_id: 'trip-1',
        trip_name: 'Umrah 2026',
        end_date: '2026-12-01',
        required_until: '2027-06-01',
      },
    ];

    const parsed = parsePassportUpdateError({
      message: 'PASSPORT_STILL_INSUFFICIENT',
      details: JSON.stringify(failingTrips),
    });

    expect(parsed.code).toBe('PASSPORT_STILL_INSUFFICIENT');
    expect(parsed.failingTrips).toEqual(failingTrips);
  });

  it('tolerates unparsable, non-array and missing details', () => {
    const broken = parsePassportUpdateError({
      message: 'PASSPORT_STILL_INSUFFICIENT',
      details: '{not json',
    });
    const notArray = parsePassportUpdateError({
      message: 'PASSPORT_STILL_INSUFFICIENT',
      details: '{"trip_id":"trip-1"}',
    });
    const missing = parsePassportUpdateError({
      message: 'PASSPORT_STILL_INSUFFICIENT',
      details: null,
    });

    expect(broken.failingTrips).toEqual([]);
    expect(notArray.failingTrips).toEqual([]);
    expect(missing.failingTrips).toEqual([]);
  });

  it('never attaches failing trips to a different code', () => {
    const parsed = parsePassportUpdateError({
      message: 'TOKEN_EXPIRED',
      details: '[{"trip_id":"trip-1"}]',
    });

    expect(parsed.failingTrips).toEqual([]);
  });
});

describe('classifyPassportUpdateToken', () => {
  it('reports a live token when nothing was used, revoked or expired', () => {
    expect(classifyPassportUpdateToken(buildRecord(), NOW)).toBe('live');
  });

  it('reports revoked before any other state', () => {
    const record = buildRecord({
      revoked_at: '2026-09-13T11:00:00.000Z',
      used_at: '2026-09-13T11:00:00.000Z',
      expires_at: '2026-09-01T12:00:00.000Z',
    });

    expect(classifyPassportUpdateToken(record, NOW)).toBe('revoked');
  });

  it('reports used before expired', () => {
    const record = buildRecord({
      used_at: '2026-09-13T11:00:00.000Z',
      expires_at: '2026-09-01T12:00:00.000Z',
    });

    expect(classifyPassportUpdateToken(record, NOW)).toBe('used');
  });

  it('reports expired once expires_at is in the past', () => {
    const record = buildRecord({ expires_at: '2026-09-13T11:59:59.000Z' });

    expect(classifyPassportUpdateToken(record, NOW)).toBe('expired');
  });

  it('treats expires_at exactly equal to now as expired', () => {
    const record = buildRecord({ expires_at: NOW.toISOString() });

    expect(classifyPassportUpdateToken(record, NOW)).toBe('expired');
  });

  it('defaults now to the current clock', () => {
    const record = buildRecord({ expires_at: '2000-01-01T00:00:00.000Z' });

    expect(classifyPassportUpdateToken(record)).toBe('expired');
  });
});
