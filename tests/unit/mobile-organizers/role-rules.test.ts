import { describe, expect, it } from 'vitest';

import {
  APP_ORGANIZER_ROLE,
  filterAssignableRoles,
  filterWebAccessibleRoles,
  isAppOrganizerOnly,
  resolveDefaultWebRole,
} from '@/lib/helpers/role-utils';

// Card #817: a mobiele organisator ('app_organizer') exists in the app only.

describe('app_organizer is never a web role', () => {
  it('is filtered from the roles the web shows or routes to', () => {
    expect(filterWebAccessibleRoles(['app_organizer'])).toEqual([]);
    expect(filterWebAccessibleRoles(['app_organizer', 'guide'])).toEqual([]);
    expect(filterWebAccessibleRoles(['app_organizer', 'pilgrim'])).toEqual(['pilgrim']);
  });

  it('is never offered in a role switcher, which keeps other roles as before', () => {
    expect(filterAssignableRoles(['admin', 'guide', 'pilgrim', APP_ORGANIZER_ROLE])).toEqual([
      'guide',
      'pilgrim',
    ]);
  });
});

describe('isAppOrganizerOnly', () => {
  it.each([[['app_organizer']], [['app_organizer', 'guide']]])('is true for %j', (roles) => {
    expect(isAppOrganizerOnly(roles)).toBe(true);
  });

  it.each([[['app_organizer', 'pilgrim']], [['guide']], [['organizer']], [[]]])(
    'is false for %j',
    (roles) => {
      expect(isAppOrganizerOnly(roles)).toBe(false);
    },
  );
});

describe('resolveDefaultWebRole', () => {
  it('has no dashboard for a row that exists for the app organizer role', () => {
    expect(resolveDefaultWebRole(['app_organizer'])).toBeNull();
    expect(resolveDefaultWebRole(['app_organizer', 'guide'])).toBeNull();
  });

  it('keeps the first web role, and the pilgrim fallback for other rows', () => {
    expect(resolveDefaultWebRole(['organizer', 'pilgrim'])).toBe('organizer');
    expect(resolveDefaultWebRole(['app_organizer', 'pilgrim'])).toBe('pilgrim');
    expect(resolveDefaultWebRole(['guide'])).toBe('pilgrim');
  });
});
