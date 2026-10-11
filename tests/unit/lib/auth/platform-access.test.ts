import { describe, expect, it } from 'vitest';

import {
  ADMIN_USE_ADMIN_APP,
  canActAsOrganizer,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { filterWebAccessibleRoles, PLATFORM_BLOCKED_ROLES } from '@/lib/helpers/role-utils';

describe('resolvePlatformAccess', () => {
  it.each([
    [['admin']],
    [['admin', 'organizer']],
    [['organizer', 'admin']],
    [['organizer', 'guide', 'admin']],
  ])('denies %j and points at the admin app', (roles) => {
    expect(resolvePlatformAccess(roles)).toEqual({
      allowed: false,
      reason: ADMIN_USE_ADMIN_APP,
    });
  });

  it.each([[['organizer']], [['organizer', 'guide']], [['organizer', 'pilgrim']], [['pilgrim']]])(
    'allows %j',
    (roles) => {
      expect(resolvePlatformAccess(roles)).toEqual({ allowed: true });
    },
  );

  // Guide-only stays blocked at login (no organizer role), not by this policy —
  // the policy only adds the admin rule on top of today's behaviour.
  it('does not itself deny a guide-only account', () => {
    expect(resolvePlatformAccess(['guide'])).toEqual({ allowed: true });
  });

  it('allows an empty role set (callers still require a role of their own)', () => {
    expect(resolvePlatformAccess([])).toEqual({ allowed: true });
  });
});

describe('canActAsOrganizer', () => {
  it('accepts an organizer', () => {
    expect(canActAsOrganizer(['organizer'])).toBe(true);
  });

  it('accepts an organizer who is also a guide', () => {
    expect(canActAsOrganizer(['organizer', 'guide'])).toBe(true);
  });

  it('rejects an admin-only account', () => {
    expect(canActAsOrganizer(['admin'])).toBe(false);
  });

  it('rejects an admin + organizer account', () => {
    expect(canActAsOrganizer(['admin', 'organizer'])).toBe(false);
  });

  it.each([[['guide']], [['pilgrim']], [[]], [null], [undefined]])('rejects %j', (roles) => {
    expect(canActAsOrganizer(roles)).toBe(false);
  });
});

describe('PLATFORM_BLOCKED_ROLES', () => {
  it('blocks admin and guide', () => {
    expect([...PLATFORM_BLOCKED_ROLES].sort()).toEqual(['admin', 'guide']);
  });

  it('filters admin and guide out of the web role pickers', () => {
    expect(filterWebAccessibleRoles(['admin', 'organizer', 'guide', 'pilgrim'])).toEqual([
      'organizer',
      'pilgrim',
    ]);
  });
});
