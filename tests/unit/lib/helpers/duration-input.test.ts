/* eslint-disable no-magic-numbers */
import { describe, expect, it } from 'vitest';

import { formatDuration, parseDuration, stepDuration } from '@/lib/helpers/duration-input';

describe('duration input (card #853)', () => {
  it.each([
    [0, '0:00'],
    [30, '0:30'],
    [90, '1:30'],
    [1440, '24:00'],
  ])('shows %i minutes as %s', (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
    expect(parseDuration(text)).toBe(minutes);
  });

  it.each([
    ['1:30', 90],
    [' 2 ', 120],
    ['00:05', 5],
  ])('reads "%s"', (text, minutes) => {
    expect(parseDuration(text)).toBe(minutes);
  });

  it.each(['', 'abc', '1:60', '1:5', '24:01', '25', '-1', '1,5'])('refuses "%s"', (text) => {
    expect(parseDuration(text)).toBeNull();
  });

  it('steps a quarter and stays inside 0:00 to 24:00', () => {
    expect(stepDuration('1:00', 1, 60)).toBe('1:15');
    expect(stepDuration('0:10', -1, 60)).toBe('0:00');
    expect(stepDuration('24:00', 1, 60)).toBe('24:00');
    expect(stepDuration('abc', -1, 60)).toBe('0:45');
  });
});
