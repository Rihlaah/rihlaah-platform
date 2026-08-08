import { describe, expect, it } from 'vitest';

import {
  isSignedOutAuthEvent,
  resolveAuthLookupRedirect,
  resolveDashboardGuardRedirect,
} from '@/lib/auth/dashboard-guard';

import type { DashboardGuardState } from '@/lib/auth/dashboard-guard';
import type { AuthChangeEvent } from '@supabase/supabase-js';

const ORGANIZER = { id: 'user-1', role: ['organizer'] };
const PILGRIM = { id: 'user-2', role: ['pilgrim'] };

function guardState(overrides: Partial<DashboardGuardState> = {}): DashboardGuardState {
  return {
    isPending: false,
    isError: false,
    user: ORGANIZER,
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

describe('resolveDashboardGuardRedirect', () => {
  it('stays put while the current-user query is still pending', () => {
    expect(resolveDashboardGuardRedirect(guardState({ isPending: true, user: undefined }))).toBe(
      null,
    );
  });

  it('stays put when the current-user query failed transiently', () => {
    expect(resolveDashboardGuardRedirect(guardState({ isError: true, user: undefined }))).toBe(
      null,
    );
  });

  it('keeps a resolved user on the page', () => {
    expect(resolveDashboardGuardRedirect(guardState())).toBe(null);
  });

  it('sends a resolved signed-out visitor to /login', () => {
    expect(resolveDashboardGuardRedirect(guardState({ user: null }))).toBe('/login');
  });

  it('lets a signed-in user through on pages that do not gate on a role', () => {
    expect(resolveDashboardGuardRedirect(guardState({ user: PILGRIM }))).toBe(null);
  });

  it('sends a signed-in user without the required role to the dispatcher, not to /login', () => {
    expect(
      resolveDashboardGuardRedirect(guardState({ user: PILGRIM, hasRequiredRole: false })),
    ).toBe('/dashboard');
  });

  it('does not redirect on a pending role check before the role is known', () => {
    expect(
      resolveDashboardGuardRedirect(
        guardState({ isPending: true, user: undefined, hasRequiredRole: false }),
      ),
    ).toBe(null);
  });
});

describe('resolveAuthLookupRedirect', () => {
  it('sends a confirmed signed-out visitor to /login', () => {
    expect(resolveAuthLookupRedirect({ user: null, error: null })).toBe('/login');
  });

  it('keeps a signed-in visitor on the page', () => {
    expect(resolveAuthLookupRedirect({ user: ORGANIZER, error: null })).toBe(null);
  });

  // GoTrue returns { user: null, error } when it cannot answer — indistinguishable
  // from a sign-out unless the error is inspected.
  it('stays put when the lookup itself failed', () => {
    expect(resolveAuthLookupRedirect({ user: null, error: new Error('fetch failed') })).toBe(null);
  });
});
