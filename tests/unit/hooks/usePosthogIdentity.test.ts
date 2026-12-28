// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { usePosthogIdentify, usePosthogSignOutReset } from '@/hooks/usePosthogIdentity';

// Card #667: every sign-out resets PostHog; a signed-in user is identified.

const identity = vi.hoisted(() => ({
  identifyPosthogUser: vi.fn(),
  resetPosthogUser: vi.fn(),
  isPosthogUserIdentified: vi.fn(),
}));
vi.mock('@/lib/observability/posthog/posthog-identity', () => identity);

const auth = vi.hoisted(() => ({
  listener: null as null | ((event: string) => void),
  unsubscribe: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (listener: (event: string) => void) => {
        auth.listener = listener;
        return { data: { subscription: { unsubscribe: auth.unsubscribe } } };
      },
      getSession: auth.getSession,
    },
  },
}));

const currentUser = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({ useCurrentUser: () => currentUser }));

beforeEach(() => {
  vi.clearAllMocks();
  auth.listener = null;
  currentUser.data = null;
  identity.isPosthogUserIdentified.mockReturnValue(true);
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'a' } } } });
});

describe('usePosthogSignOutReset', () => {
  it('resets on a browser sign-out', () => {
    renderHook(() => usePosthogSignOutReset('/dashboard'));

    auth.listener?.('SIGNED_OUT');

    expect(identity.resetPosthogUser).toHaveBeenCalledTimes(1);
  });

  it('ignores other auth events', () => {
    renderHook(() => usePosthogSignOutReset('/dashboard'));

    auth.listener?.('TOKEN_REFRESHED');

    expect(identity.resetPosthogUser).not.toHaveBeenCalled();
  });

  it('resets after a server-side sign-out left no session', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null } });

    renderHook(() => usePosthogSignOutReset('/login'));

    await waitFor(() => expect(identity.resetPosthogUser).toHaveBeenCalledTimes(1));
  });

  it('keeps an identified user who still has a session', async () => {
    renderHook(() => usePosthogSignOutReset('/dashboard'));

    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    expect(identity.resetPosthogUser).not.toHaveBeenCalled();
  });

  it('unsubscribes on unmount', () => {
    const hook = renderHook(() => usePosthogSignOutReset('/dashboard'));

    hook.unmount();

    expect(auth.unsubscribe).toHaveBeenCalled();
  });
});

describe('usePosthogIdentify', () => {
  it('identifies the current user once loaded', async () => {
    const user = { auth_user_id: 'auth-uuid', role: ['organizer'], organization_id: 'org-1' };
    currentUser.data = user;
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'auth-uuid' } } } });

    renderHook(() => usePosthogIdentify());

    await waitFor(() => expect(identity.identifyPosthogUser).toHaveBeenCalledWith(user));
  });

  it('skips a cached row of another account than the signed-in one', async () => {
    currentUser.data = { auth_user_id: 'previous-account', role: ['organizer'] };
    auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'new-account' } } } });

    renderHook(() => usePosthogIdentify());

    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    expect(identity.identifyPosthogUser).not.toHaveBeenCalled();
  });

  it('skips a cached row when no session is left', async () => {
    currentUser.data = { auth_user_id: 'previous-account', role: ['organizer'] };
    auth.getSession.mockResolvedValue({ data: { session: null } });

    renderHook(() => usePosthogIdentify());

    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    expect(identity.identifyPosthogUser).not.toHaveBeenCalled();
  });

  it('skips a check that finishes after unmount', async () => {
    currentUser.data = { auth_user_id: 'auth-uuid', role: ['organizer'] };
    let resolveSession: (value: unknown) => void = () => undefined;
    auth.getSession.mockReturnValue(new Promise((resolve) => (resolveSession = resolve)));

    const hook = renderHook(() => usePosthogIdentify());
    hook.unmount();
    resolveSession({ data: { session: { user: { id: 'auth-uuid' } } } });

    await waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await Promise.resolve();
    expect(identity.identifyPosthogUser).not.toHaveBeenCalled();
  });

  it('does nothing without a user', () => {
    renderHook(() => usePosthogIdentify());

    expect(identity.identifyPosthogUser).not.toHaveBeenCalled();
  });
});
