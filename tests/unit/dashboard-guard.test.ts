import { describe, expect, it } from 'vitest';

import { isSignedOutAuthEvent, resolveOrganizerGuardRedirect } from '@/lib/auth/dashboard-guard';

import type { OrganizerGuardState } from '@/lib/auth/dashboard-guard';
import type { AuthChangeEvent } from '@supabase/supabase-js';

const ORGANIZER = { id: 'user-1', role: ['organizer'] };
const PILGRIM = { id: 'user-2', role: ['pilgrim'] };

function guardState(overrides: Partial<OrganizerGuardState> = {}): OrganizerGuardState {
  return {
    isPending: false,
    isError: false,
    user: ORGANIZER,
    isOrganizer: true,
    ...overrides,
  };
}

describe('isSignedOutAuthEvent', () => {
  it('treats an explicit sign-out as authoritative', () => {
    expect(isSignedOutAuthEvent('SIGNED_OUT')).toBe(true);
  });

  // The Trello #108 race: a back-navigation remount replays INITIAL_SESSION
  // with session === null before the session is restored from storage.
  it.each<AuthChangeEvent>([
    'INITIAL_SESSION',
    'SIGNED_IN',
    'TOKEN_REFRESHED',
    'USER_UPDATED',
    'PASSWORD_RECOVERY',
  ])('ignores %s so a restoring session is not mistaken for a sign-out', (event) => {
    expect(isSignedOutAuthEvent(event)).toBe(false);
  });
});

describe('resolveOrganizerGuardRedirect', () => {
  it('stays put while the current-user query is still pending', () => {
    expect(resolveOrganizerGuardRedirect(guardState({ isPending: true, user: undefined }))).toBe(
      null,
    );
  });

  it('stays put when the current-user query failed transiently', () => {
    expect(resolveOrganizerGuardRedirect(guardState({ isError: true, user: undefined }))).toBe(
      null,
    );
  });

  it('keeps a resolved organizer on the page', () => {
    expect(resolveOrganizerGuardRedirect(guardState())).toBe(null);
  });

  it('sends a resolved signed-out visitor to /login', () => {
    expect(resolveOrganizerGuardRedirect(guardState({ user: null, isOrganizer: false }))).toBe(
      '/login',
    );
  });

  it('sends a signed-in non-organizer to the dispatcher, not to /login', () => {
    expect(resolveOrganizerGuardRedirect(guardState({ user: PILGRIM, isOrganizer: false }))).toBe(
      '/dashboard',
    );
  });

  it('does not redirect a pending non-organizer before the role is known', () => {
    expect(
      resolveOrganizerGuardRedirect(
        guardState({ isPending: true, user: undefined, isOrganizer: false }),
      ),
    ).toBe(null);
  });
});
