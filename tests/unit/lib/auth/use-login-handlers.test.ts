// @vitest-environment jsdom
import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { LoginState } from '@/app/(auth)/login/loginTypes';
import type { UserOrganization } from '@/lib/types';

import { INITIAL_LOGIN_STATE } from '@/app/(auth)/login/loginTypes';
import { useLoginHandlers } from '@/app/(auth)/login/useLoginHandlers';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

// Hoisted so the vi.mock factories below can close over them without hitting
// the temporal dead zone when the mocked modules are first imported. This
// overrides the global next/navigation mock from tests/setup.ts (which mints
// a fresh vi.fn() per render, making call assertions impossible) with a
// single stable router shared across renders.
const { router } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/login',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

let usersTableRows: { role: string | string[]; login_app_id: string | null }[] = [];

const signInMock = vi.fn();
vi.mock('@/lib/services/auth/flows/sign-in-client', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  signInThroughGateway: (...args: unknown[]) => signInMock(...args),
}));
const signOutMock = vi.fn();

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: {
      signOut: (...args: unknown[]) => signOutMock(...args),
    },
    from: (table: string) => {
      if (table !== 'users') {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        select: () => ({
          eq: async () => ({ data: usersTableRows }),
        }),
      };
    },
    rpc: () => Promise.resolve({ error: null }),
  },
}));

const getUserByAuthIdAndOrganizationMock = vi.fn();
const getUserOrganizationsMock = vi.fn();
const getByIdMock = vi.fn();

vi.mock('@/lib/database', () => ({
  userService: {
    getUserByAuthIdAndOrganization: (...args: unknown[]) =>
      getUserByAuthIdAndOrganizationMock(...args),
    getUserOrganizations: (...args: unknown[]) => getUserOrganizationsMock(...args),
    getById: (...args: unknown[]) => getByIdMock(...args),
  },
}));

const updateLastLoginMock = vi.fn();
vi.mock('@/lib/auth-utils', () => ({
  updateLastLogin: (...args: unknown[]) => updateLastLoginMock(...args),
}));

// jsdom in this project's Vitest config does not expose window.localStorage /
// window.sessionStorage (no --localstorage-file / opaque-origin quirk), so the
// storage helpers are mocked at the module boundary instead of relying on the
// real Web Storage API.
const setCurrentOrganizationIdMock = vi.fn();
vi.mock('@/lib/storage/organization-storage', () => ({
  setCurrentOrganizationId: (...args: unknown[]) => setCurrentOrganizationIdMock(...args),
}));

// Card #703: after sign-in the language cookie follows the profile.
const syncLocaleMock = vi.fn();
vi.mock('@/lib/services/locale/locale-preference-client', () => ({
  syncLocaleAfterSignIn: (...args: unknown[]) => syncLocaleMock(...args),
}));

const setCurrentRoleMock = vi.fn();
vi.mock('@/lib/storage/role-storage', () => ({
  setCurrentRole: (...args: unknown[]) => setCurrentRoleMock(...args),
}));

function makeOrganization(organizationId: string): UserOrganization {
  return {
    organization_id: organizationId,
    role: ['organizer'],
    status: 'active',
    organization: { id: organizationId, company_name: 'Test Reizen' },
  };
}

function useHarness(initial: LoginState) {
  const [state, setState] = useState(initial);
  const captcha = useCaptchaChallenge();
  const handlers = useLoginHandlers(state, setState, captcha);
  return { state, handlers, captcha };
}

function fakeSubmitEvent(): React.FormEvent {
  return { preventDefault: vi.fn() } as unknown as React.FormEvent;
}

function loginState(overrides: Partial<LoginState> = {}): LoginState {
  return { ...INITIAL_LOGIN_STATE, email: 'user@test.nl', password: 'secret123', ...overrides };
}

beforeEach(() => {
  usersTableRows = [];
  signInMock.mockReset();
  signOutMock.mockReset().mockResolvedValue({ error: null });
  getUserByAuthIdAndOrganizationMock.mockReset();
  getUserOrganizationsMock.mockReset();
  getByIdMock.mockReset();
  updateLastLoginMock.mockReset().mockResolvedValue(undefined);
  setCurrentOrganizationIdMock.mockReset();
  setCurrentRoleMock.mockReset();
  syncLocaleMock.mockReset().mockResolvedValue(undefined);
  router.push.mockClear();
  router.replace.mockClear();
});

describe('TC-AUTH-002: handleLogin with an invalid password', () => {
  it('shows the generic invalid-credentials message and does not redirect', async () => {
    signInMock.mockResolvedValue({
      ok: false,
      errorCode: 'invalid_credentials',
      message: 'Ongeldig e-mailadres of wachtwoord. Probeer het opnieuw.',
    });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.error).toBe(
      'Ongeldig e-mailadres of wachtwoord. Probeer het opnieuw.',
    );
    expect(result.current.state.loading).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('handleLogin and the captcha (card #690)', () => {
  const TEST_SITE_KEY = '1x00000000000000000000AA';

  async function submit(result: { current: ReturnType<typeof useHarness> }) {
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
  }

  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', TEST_SITE_KEY));
  afterEach(() => vi.unstubAllEnvs());

  it('a correct first sign-in sends no token and never shows the widget', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['admin'], login_app_id: null }];
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await submit(result);
    expect(signInMock.mock.calls[0][0].captchaToken).toBeNull();
    expect(result.current.captcha.state.visible).toBe(false);
  });

  it('captcha_required shows the widget with a neutral line, not the credentials error', async () => {
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'x' });
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await submit(result);
    expect(result.current.captcha.state.visible).toBe(true);
    expect(result.current.state.error).toBe('');
    expect(result.current.state.loading).toBe(false);
  });

  it('does not send while the challenge is unsolved, then resends with the token', async () => {
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'x' });
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await submit(result);
    await submit(result);
    expect(signInMock).toHaveBeenCalledTimes(1);

    act(() => result.current.captcha.onToken('tok-1'));
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['admin'], login_app_id: null }];
    await submit(result);
    expect(signInMock).toHaveBeenCalledTimes(2);
    expect(signInMock.mock.calls[1][0].captchaToken).toBe('tok-1');
  });

  it('captcha_failed resets the widget and drops the token', async () => {
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'x' });
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await submit(result);
    act(() => result.current.captcha.onToken('tok-1'));
    const resetsBefore = result.current.captcha.state.resetCount;
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_failed', message: 'x' });
    await submit(result);
    expect(result.current.captcha.token).toBeNull();
    expect(result.current.captcha.state.resetCount).toBe(resetsBefore + 1);
    expect(result.current.state.error).toBe('');
  });

  it('without a site key the captcha message is shown as the error instead', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '');
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'Neutraal' });
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await submit(result);
    expect(result.current.state.error).toBe('Neutraal');
  });
});

describe('TC-AUTH-003: handleLogin for a pilgrim-only account', () => {
  it('signs the pilgrim out and shows the mobile-app-only message', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['pilgrim'], login_app_id: null }];

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(signOutMock).toHaveBeenCalled();
    expect(result.current.state.error).toBe(
      'U kunt niet inloggen in de web-applicatie. Log in via de mobiele app om toegang te krijgen tot uw account.',
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});

// Card #817: the login of a company's own app never enters the platform.
describe('handleLogin for the login of a company app', () => {
  it.each(['pilgrim', 'guide', 'organizer', 'admin'])('signs a %s out', async (role) => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: [role], login_app_id: 'demotravel' }];

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(signOutMock).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

// Card #281: an admin (also admin + organizer) now logs in and is routed to
// the org picker instead of the admin-app denial (superseded card #279 flow).
describe('handleLogin for an admin account', () => {
  it.each([[['admin']], [['admin', 'organizer']]])(
    'does not sign %j out and routes to the org picker',
    async (role) => {
      signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
      usersTableRows = [{ role, login_app_id: null }];

      const { result } = renderHook(() => useHarness(loginState()), { wrapper });
      await act(async () => {
        await result.current.handlers.handleLogin(fakeSubmitEvent());
      });

      expect(signOutMock).not.toHaveBeenCalled();
      expect(getUserOrganizationsMock).not.toHaveBeenCalled();
      expect(syncLocaleMock).toHaveBeenCalledTimes(1);
      expect(router.push).toHaveBeenCalledWith('/select-organization');
    },
  );

  it('routes to the org picker for an organizer whose account also holds an admin row', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [
      { role: ['organizer'], login_app_id: null },
      { role: ['admin'], login_app_id: null },
    ];

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(router.push).toHaveBeenCalledWith('/select-organization');
    expect(getUserOrganizationsMock).not.toHaveBeenCalled();
  });
});

describe('handleLogin for a guide-only account', () => {
  it('signs the guide out and shows the mobile-app-only message', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['guide'], login_app_id: null }];

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(signOutMock).toHaveBeenCalled();
    expect(result.current.state.error).toContain('Log in via de mobiele app');
    expect(syncLocaleMock).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('TC-AUTH-010: handleLogin for an inactive dashboard account', () => {
  it('signs the user out and shows the inactive-account message', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['organizer'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([makeOrganization('org-1')]);
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({ status: 'inactive', role: 'organizer' });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(signOutMock).toHaveBeenCalled();
    expect(result.current.state.error).toBe(
      'Uw account is niet actief. Neem contact op met de beheerder.',
    );
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('TC-AUTH-001: handleLogin for a single-organization organizer', () => {
  it('completes login and redirects to /dashboard', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['organizer'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([makeOrganization('org-1')]);
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({ status: 'active', role: 'organizer' });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.error).toBe('');
    expect(updateLastLoginMock).toHaveBeenCalled();
    expect(syncLocaleMock).toHaveBeenCalledTimes(1);
    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(setCurrentRoleMock).toHaveBeenCalledWith('organizer');
    expect(setCurrentOrganizationIdMock).toHaveBeenCalledWith('org-1');
  });
});

// Card #186: a marketer logs in on the web and lands on the analytics page.
describe('handleLogin for a marketer account', () => {
  it('completes login and lands on the booking analytics page', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['marketer'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([makeOrganization('org-1')]);
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({ status: 'active', role: ['marketer'] });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.error).toBe('');
    expect(signOutMock).not.toHaveBeenCalled();
    expect(setCurrentRoleMock).toHaveBeenCalledWith('marketer');
    expect(router.push).toHaveBeenCalledWith('/dashboard/organisator/boekingen/analytics');
  });
});

describe('TC-AUTH-004 & TC-AUTH-005: multi-organization login', () => {
  function primeMultiOrgModal() {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['organizer'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([
      makeOrganization('org-1'),
      makeOrganization('org-2'),
    ]);
  }

  it('shows the organization-select modal for a multi-org user', async () => {
    primeMultiOrgModal();

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.showOrganizationModal).toBe(true);
    expect(result.current.state.userOrganizations).toHaveLength(2);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('completes login and redirects once an organization is selected', async () => {
    primeMultiOrgModal();
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({ status: 'active', role: 'organizer' });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
    await act(async () => {
      await result.current.handlers.handleOrganizationSelect('org-1');
    });

    expect(result.current.state.showOrganizationModal).toBe(false);
    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(setCurrentOrganizationIdMock).toHaveBeenCalledWith('org-1');
  });

  it('signs the user out and stays on /login when the modal is closed without a selection', async () => {
    primeMultiOrgModal();

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
    act(() => {
      result.current.handlers.handleOrganizationClose();
    });

    expect(result.current.state.showOrganizationModal).toBe(false);
    expect(signOutMock).toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });
});

describe('TC-AUTH-012: multi-role login', () => {
  it('shows the role-select modal when a user has two non-admin web roles', async () => {
    // NOTE: the plan's automation script tests checkUserRoles(['organizer', 'guide']) expecting
    // the modal, but the real code filters PLATFORM_BLOCKED_ROLES (admin, guide) via filterWebAccessibleRoles
    // before counting non-admin roles, so a guide role never contributes to this branch. Two
    // *web-accessible* non-admin roles (organizer + pilgrim) are what actually trigger it.
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['organizer', 'pilgrim'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([makeOrganization('org-1')]);
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({
      status: 'active',
      role: ['organizer', 'pilgrim'],
    });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.showRoleModal).toBe(true);
    expect(result.current.state.userRoles).toEqual(['organizer', 'pilgrim']);
    expect(router.push).not.toHaveBeenCalled();
  });

  it('completes login with the selected role and redirects', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['organizer', 'pilgrim'], login_app_id: null }];
    getUserOrganizationsMock.mockResolvedValue([makeOrganization('org-1')]);
    getUserByAuthIdAndOrganizationMock.mockResolvedValue({
      status: 'active',
      role: ['organizer', 'pilgrim'],
    });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
    await act(async () => {
      await result.current.handlers.handleRoleSelect('organizer');
    });

    expect(result.current.state.showRoleModal).toBe(false);
    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(setCurrentRoleMock).toHaveBeenCalledWith('organizer');
  });
});

describe('handleLogin gateway refusals', () => {
  it.each([
    [
      'role_not_allowed',
      'U kunt niet inloggen in de web-applicatie. Log in via de mobiele app om toegang te krijgen tot uw account.',
    ],
    ['account_inactive', 'Uw account is niet actief. Neem contact op met de beheerder.'],
    ['try_again', 'Inloggen is nu niet mogelijk. Probeer het later opnieuw.'],
  ])('shows the line for %s and does not redirect', async (errorCode, message) => {
    signInMock.mockResolvedValue({ ok: false, errorCode, message });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state.error).toBe(message);
    expect(router.push).not.toHaveBeenCalled();
    expect(getUserOrganizationsMock).not.toHaveBeenCalled();
  });
});

describe('handleLogin when the account has 2FA', () => {
  it('opens the code step on mfa_required, keeps the password and signs nothing in', async () => {
    signInMock.mockResolvedValue({ ok: false, errorCode: 'mfa_required', message: 'x' });

    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });

    expect(result.current.state).toMatchObject({
      secondFactor: 'code',
      password: 'secret123',
      error: '',
      loading: false,
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  it('spends the token that opened the step, so the code step asks for a new one', async () => {
    vi.stubEnv('NEXT_PUBLIC_TURNSTILE_SITE_KEY', '1x00000000000000000000AA');
    signInMock.mockResolvedValue({ ok: false, errorCode: 'captcha_required', message: 'x' });
    const { result } = renderHook(() => useHarness(loginState()), { wrapper });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
    act(() => result.current.captcha.onToken('tok-1'));
    signInMock.mockResolvedValue({ ok: false, errorCode: 'mfa_required', message: 'x' });
    await act(async () => {
      await result.current.handlers.handleLogin(fakeSubmitEvent());
    });
    expect(result.current.state.secondFactor).toBe('code');
    expect(result.current.captcha.token).toBeNull();
    vi.unstubAllEnvs();
  });

  it('finishes the normal sign-in after a correct code', async () => {
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    usersTableRows = [{ role: ['admin'], login_app_id: null }];

    const { result } = renderHook(
      () => useHarness(loginState({ secondFactor: 'code', secondFactorCode: '123456' })),
      { wrapper },
    );
    await act(async () => {
      await result.current.handlers.handleSecondFactorSubmit(fakeSubmitEvent());
    });

    expect(router.push).toHaveBeenCalledWith('/select-organization');
    expect(result.current.state.password).toBe('');
  });
});
