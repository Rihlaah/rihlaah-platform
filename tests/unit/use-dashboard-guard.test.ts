// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import { intlWrapper } from '../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Hoisted so the vi.mock factories below can close over them without hitting
// the temporal dead zone when the mocked modules are first imported.
const { router, currentUserQuery } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  currentUserQuery: {
    data: undefined as unknown,
    isPending: true,
    isError: false,
  },
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/hooks/queries/useCurrentUser', () => ({ useCurrentUser: () => currentUserQuery }));

function givenCurrentUser(state: Partial<typeof currentUserQuery>): void {
  Object.assign(currentUserQuery, state);
}

const ORGANIZER = { id: 'user-1', role: ['organizer'] };

describe('useDashboardGuard', () => {
  beforeEach(() => {
    router.push.mockClear();
    router.replace.mockClear();
    givenCurrentUser({ data: undefined, isPending: true, isError: false });
  });

  it('stays put while the current-user query is pending', () => {
    renderHook(() => useDashboardGuard(), { wrapper });

    expect(router.replace).not.toHaveBeenCalled();
  });

  it('stays put when the current-user query failed transiently', () => {
    givenCurrentUser({ isPending: false, isError: true });

    renderHook(() => useDashboardGuard(), { wrapper });

    expect(router.replace).not.toHaveBeenCalled();
  });

  it('keeps a resolved user on the page', () => {
    givenCurrentUser({ data: ORGANIZER, isPending: false });

    renderHook(() => useDashboardGuard(), { wrapper });

    expect(router.replace).not.toHaveBeenCalled();
  });

  // The Trello #108 fix: `push` is what corrupted the back-stack.
  it('redirects a resolved signed-out visitor with replace, never push', () => {
    givenCurrentUser({ data: null, isPending: false });

    renderHook(() => useDashboardGuard(), { wrapper });

    expect(router.replace).toHaveBeenCalledWith('/login');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('sends a signed-in user without the required role to the dispatcher', () => {
    givenCurrentUser({ data: ORGANIZER, isPending: false });

    renderHook(() => useDashboardGuard(false), { wrapper });

    expect(router.replace).toHaveBeenCalledWith('/dashboard');
  });

  it('does not act on a failed role check while the user is still pending', () => {
    givenCurrentUser({ data: undefined, isPending: true });

    renderHook(() => useDashboardGuard(false), { wrapper });

    expect(router.replace).not.toHaveBeenCalled();
  });
});
