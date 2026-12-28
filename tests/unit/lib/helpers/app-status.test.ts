import { describe, expect, it } from 'vitest';

import { noAccessLabel, pilgrimAccessOf } from '@/lib/helpers/app-status';

import type { NoAccessReason, PilgrimAppStatus } from '@/lib/types/app-access';

function statusOf(reason: NoAccessReason | null): PilgrimAppStatus {
  return {
    tripId: `trip-${reason}`,
    pilgrimId: 'p-1',
    userId: 'user-1',
    status: reason ? 'no_access' : 'activated',
    reason,
    accessFrom: null,
    invitedAt: null,
    openedAt: null,
    viaName: null,
  };
}

describe('pilgrimAccessOf (card #826)', () => {
  it('has access when one trip gives it, also while the mail is on its way', () => {
    expect(pilgrimAccessOf([statusOf('ended'), statusOf(null)]).hasAccess).toBe(true);
    expect(pilgrimAccessOf([statusOf('mail_pending')])).toMatchObject({
      hasAccess: true,
      blocking: null,
    });
  });

  it('lets an account that was switched off by hand be switched on', () => {
    expect(pilgrimAccessOf([statusOf('switched_off')])).toMatchObject({
      hasAccess: false,
      canSwitchOn: true,
    });
    expect(pilgrimAccessOf([statusOf('deposit_open')]).canSwitchOn).toBe(false);
  });

  it('gives the reason that can still change before one of a past trip', () => {
    const { blocking } = pilgrimAccessOf([statusOf('ended'), statusOf('deposit_open')]);

    expect(blocking?.reason).toBe('deposit_open');
  });

  it('has no reason without a trip', () => {
    expect(pilgrimAccessOf([])).toEqual({ hasAccess: false, canSwitchOn: false, blocking: null });
  });
});

it('names the date from which there is access', () => {
  const translate = (key: string, values?: Record<string, unknown>) =>
    `${key} ${values?.date ?? ''}`.trim();

  expect(
    noAccessLabel({ reason: 'too_early', accessFrom: '2027-05-01' }, translate as never, 'nl'),
  ).toBe('accessFrom 1 mei 2027');
  expect(noAccessLabel({ reason: 'off', accessFrom: null }, translate as never, 'nl')).toBe(
    'reason.off',
  );
});
