import { describe, expect, it } from 'vitest';

import {
  EXTRAS_FALLBACK_ERROR,
  findChangedExtras,
  isExtrasEditLocked,
  organizerExtrasErrorMessage,
} from '@/lib/booking-extras/organizer-extras-edit';

import type { BookedExtraAssignment } from '@/lib/booking-extras/extras-assignment';

const extras: BookedExtraAssignment[] = [
  {
    extra_code: 'dinner',
    extra_name: 'Diner',
    booked_quantity: 2,
    assigned_quantity: 2,
    assignments: [{ booking_pilgrim_id: 'a', quantity: 2 }],
  },
];

describe('isExtrasEditLocked', () => {
  const now = new Date('2026-12-01T12:00:00Z');

  it('is open before the start date', () => {
    expect(isExtrasEditLocked('2026-12-02', now)).toBe(false);
  });

  it('is locked on and after the start date', () => {
    expect(isExtrasEditLocked('2026-12-01', now)).toBe(true);
    expect(isExtrasEditLocked('2026-11-20', now)).toBe(true);
  });

  it('uses Europe/Amsterdam for the day boundary', () => {
    expect(isExtrasEditLocked('2026-12-02', new Date('2026-12-01T23:30:00Z'))).toBe(true);
  });

  it('stays open without a start date', () => {
    expect(isExtrasEditLocked(null)).toBe(false);
  });
});

describe('organizerExtrasErrorMessage', () => {
  it('maps the lock and mismatch codes to Dutch', () => {
    expect(organizerExtrasErrorMessage('EXTRAS_ASSIGNMENT_LOCKED')).toMatch(
      /niet meer worden gewijzigd/,
    );
    expect(organizerExtrasErrorMessage('QUANTITY_SUM_MISMATCH')).toMatch(/geboekte stuks/);
  });

  it('falls back for unknown errors', () => {
    expect(organizerExtrasErrorMessage('boom')).toBe(EXTRAS_FALLBACK_ERROR);
    expect(organizerExtrasErrorMessage(undefined)).toBe(EXTRAS_FALLBACK_ERROR);
  });
});

describe('findChangedExtras', () => {
  it('is empty when nothing changed', () => {
    expect(findChangedExtras(extras, { dinner: { a: 2 } })).toEqual([]);
  });

  it('lists extras whose split changed', () => {
    expect(findChangedExtras(extras, { dinner: { a: 1, b: 1 } })).toEqual(['dinner']);
  });
});
