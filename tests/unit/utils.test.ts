import { describe, expect, it } from 'vitest';

import { cn, formatDate, formatTime, generateId } from '@/src/lib/helpers/utils';

// Phase 4 TODO: Add tests for all exported functions as utils grow.

describe('cn', () => {
  it('joins class strings', () => {
    expect(cn('foo', 'bar')).toBe('foo bar');
  });

  it('filters falsy values', () => {
    expect(cn('foo', undefined, false, null, 'bar')).toBe('foo bar');
  });

  it('returns empty string when all inputs are falsy', () => {
    expect(cn(undefined, false, null)).toBe('');
  });
});

describe('formatDate', () => {
  it('formats a Date object in nl-NL locale and includes the year', () => {
    const result = formatDate(new Date('2024-03-15T12:00:00.000Z'));
    expect(result).toContain('2024');
  });

  it('accepts an ISO date string', () => {
    expect(formatDate('2024-01-01T00:00:00.000Z')).toContain('2024');
  });
});

describe('formatTime', () => {
  it('returns a string matching HH:MM pattern', () => {
    const result = formatTime(new Date('2024-03-15T14:30:00.000Z'));
    expect(result).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe('generateId', () => {
  it('returns a non-empty string', () => {
    const id = generateId();
    expect(typeof id).toBe('string');
    expect(id.length).toBeGreaterThan(0);
  });

  it('returns unique values on successive calls', () => {
    // Not cryptographically guaranteed but demonstrates intent.
    // If this ever flakes, the generator needs upgrading to crypto.randomUUID().
    const results = new Set(Array.from({ length: 100 }, () => generateId()));
    expect(results.size).toBe(100);
  });
});
