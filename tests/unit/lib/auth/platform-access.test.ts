import { describe, expect, it } from 'vitest';

import {
  ADMIN_ORG_PICKER_PATH,
  canActAsOrganizer,
  resolvePlatformAccess,
} from '@/lib/auth/platform-access';
import { filterWebAccessibleRoles, PLATFORM_BLOCKED_ROLES } from '@/lib/helpers/role-utils';

describe('resolvePlatformAccess', () => {
  // Card #281: an admin may use the platform, but only through an org grant.
  it.each([
    [['admin']],
    [['admin', 'organizer']],
    [['organizer', 'admin']],
    [['organizer', 'guide', 'admin']],
  ])('allows %j only through an admin org grant', (roles) => {
    expect(resolvePlatformAccess(roles)).toEqual({ allowed: true, requiresOrgGrant: true });
  });

  it.each([[['organizer']], [['organizer', 'guide']], [['organizer', 'pilgrim']], [['pilgrim']]])(
    'allows %j without a grant',
    (roles) => {
      expect(resolvePlatformAccess(roles)).toEqual({ allowed: true, requiresOrgGrant: false });
    },
  );

  // Guide-only stays blocked at login (no organizer role), not by this policy.
  it('does not itself deny a guide-only account', () => {
    expect(resolvePlatformAccess(['guide'])).toEqual({ allowed: true, requiresOrgGrant: false });
  });

  it('allows an empty role set (callers still require a role of their own)', () => {
    expect(resolvePlatformAccess([])).toEqual({ allowed: true, requiresOrgGrant: false });
  });
});

describe('ADMIN_ORG_PICKER_PATH', () => {
  it('is the organization picker page', () => {
    expect(ADMIN_ORG_PICKER_PATH).toBe('/select-organization');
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

  // The grant path never goes through canActAsOrganizer.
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
