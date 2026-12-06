import { describe, expect, it } from 'vitest';

import { seasonDisplayLabel } from '@/lib/services/hajj/season-display-label';

describe('seasonDisplayLabel', () => {
  it('adds the month of the start date to the label', () => {
    expect(seasonDisplayLabel('Hadj 2027', '2027-05-14')).toBe('Hadj mei 2027');
  });

  it('does not repeat a month and year the label already has', () => {
    expect(seasonDisplayLabel('Hadj mei 2027', '2027-05-14')).toBe('Hadj mei 2027');
    expect(seasonDisplayLabel('Hadj MEI 2027', '2027-05-01')).toBe('Hadj mei 2027');
  });

  it('keeps the organization capitalisation of the other words', () => {
    expect(seasonDisplayLabel('Hajj met Celebrity 2027', '2027-05-14')).toBe(
      'Hajj met Celebrity mei 2027',
    );
  });

  it('uses Hadj when no word is left', () => {
    expect(seasonDisplayLabel('2027', '2027-05-14')).toBe('Hadj mei 2027');
    expect(seasonDisplayLabel('mei 2027', '2027-05-14')).toBe('Hadj mei 2027');
  });

  it('only drops the month of the start date, not another month', () => {
    expect(seasonDisplayLabel('Hadj juni', '2027-05-14')).toBe('Hadj juni mei 2027');
  });

  it('leaves the label unchanged without a start date', () => {
    expect(seasonDisplayLabel('Hadj 2027', null)).toBe('Hadj 2027');
  });
});
