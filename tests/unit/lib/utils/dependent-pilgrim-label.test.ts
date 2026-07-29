import { describe, expect, it } from 'vitest';

import { mapPersonTypeLabelToDependentLabel } from '@/lib/utils/dependent-pilgrim-label';

describe('mapPersonTypeLabelToDependentLabel', () => {
  it('maps a label containing "baby" to Baby', () => {
    expect(mapPersonTypeLabelToDependentLabel('Baby (0-1 jaar)')).toBe('Baby');
  });

  it('matches "baby" case-insensitively', () => {
    expect(mapPersonTypeLabelToDependentLabel('BABY')).toBe('Baby');
  });

  it('maps a label containing "kind" to Kind', () => {
    expect(mapPersonTypeLabelToDependentLabel('Kind')).toBe('Kind');
  });

  it('matches "kind" case-insensitively', () => {
    expect(mapPersonTypeLabelToDependentLabel('kind (2-11 jaar)')).toBe('Kind');
  });

  it('falls back to Afhankelijke for any other label', () => {
    expect(mapPersonTypeLabelToDependentLabel('Volwassene')).toBe('Afhankelijke');
  });

  it('falls back to Afhankelijke for null', () => {
    expect(mapPersonTypeLabelToDependentLabel(null)).toBe('Afhankelijke');
  });

  it('falls back to Afhankelijke for undefined', () => {
    expect(mapPersonTypeLabelToDependentLabel(undefined)).toBe('Afhankelijke');
  });

  it('falls back to Afhankelijke for an empty string', () => {
    expect(mapPersonTypeLabelToDependentLabel('')).toBe('Afhankelijke');
  });
});
