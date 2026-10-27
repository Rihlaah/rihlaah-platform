import { describe, expect, it } from 'vitest';

import { DRAG_ANNOUNCEMENTS, formatPilgrimCount } from '@/lib/visa/visa-board-copy';

import { getApproveBlockedReason } from '@/app/dashboard/organisator/visumbord/use-approve-visa-form';

const row = { first_name: 'Aisha', last_name: 'Bakker' };
const withRow = (overId: string | null) => ({
  active: { data: { current: { row } } },
  over: overId ? { id: overId } : null,
});

describe('formatPilgrimCount', () => {
  it('uses singular for one and plural otherwise', () => {
    expect(formatPilgrimCount(1)).toBe('1 pelgrim');
    expect(formatPilgrimCount(0)).toBe('0 pelgrims');
    const several = 5;
    expect(formatPilgrimCount(several)).toBe(`${several} pelgrims`);
  });
});

describe('DRAG_ANNOUNCEMENTS', () => {
  it('names the pilgrim and the column in Dutch', () => {
    expect(DRAG_ANNOUNCEMENTS.onDragStart!(withRow(null) as never)).toContain('opgepakt');
    expect(DRAG_ANNOUNCEMENTS.onDragEnd!(withRow('requested') as never)).toContain(
      'neergezet in Aangevraagd',
    );
    expect(DRAG_ANNOUNCEMENTS.onDragOver!(withRow('approved') as never)).toContain('Goedgekeurd');
    expect(DRAG_ANNOUNCEMENTS.onDragOver!(withRow(null) as never)).toBeUndefined();
    expect(DRAG_ANNOUNCEMENTS.onDragCancel!({} as never)).toBe('Verplaatsen geannuleerd');
  });
});

describe('getApproveBlockedReason', () => {
  const base = {
    mode: 'new' as const,
    hasVisaSelected: false,
    isChecked: false,
    expiryDate: '',
    dateError: null,
    isUploading: false,
  };
  it('explains each blocker and returns null when valid', () => {
    expect(getApproveBlockedReason(base)).toMatch(/vervaldatum/);
    expect(getApproveBlockedReason({ ...base, expiryDate: '2030-01-01' })).toBeNull();
    expect(getApproveBlockedReason({ ...base, isUploading: true })).toMatch(/geüpload/);
    expect(getApproveBlockedReason({ ...base, mode: 'existing' })).toMatch(/Kies/);
    expect(getApproveBlockedReason({ ...base, mode: 'existing', hasVisaSelected: true })).toMatch(
      /Bevestig/,
    );
  });
});
