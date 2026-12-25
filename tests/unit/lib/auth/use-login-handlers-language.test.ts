// @vitest-environment jsdom
import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useCaptchaChallenge } from '@/hooks/useCaptchaChallenge';

import { intlWrapper } from '../../../stubs/intl-wrapper';

import type { LoginState } from '@/app/(auth)/login/loginTypes';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';

import { INITIAL_LOGIN_STATE } from '@/app/(auth)/login/loginTypes';
import { useLoginHandlers } from '@/app/(auth)/login/useLoginHandlers';

// Card #703: after sign-in the dashboard must render in the saved language at
// once. A client navigation keeps the root layout (and its messages), so when
// the language changed the page is opened with a full navigation instead.

const { router, openPageInNewLanguage } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  openPageInNewLanguage: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/login',
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));

vi.mock('@/lib/services/locale/sign-in-navigation', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  openPageInNewLanguage,
}));

let usersTableRows: { role: string | string[]; login_app_id: string | null }[] = [];
const signInMock = vi.fn();
vi.mock('@/lib/services/auth/flows/sign-in-client', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  signInThroughGateway: (...args: unknown[]) => signInMock(...args),
}));

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    auth: { signOut: vi.fn().mockResolvedValue({ error: null }) },
    from: () => ({ select: () => ({ eq: async () => ({ data: usersTableRows }) }) }),
    rpc: () => Promise.resolve({ error: null }),
  },
}));

const getUserByAuthIdAndOrganizationMock = vi.fn();
const getUserOrganizationsMock = vi.fn();
vi.mock('@/lib/database', () => ({
  userService: {
    getUserByAuthIdAndOrganization: (...args: unknown[]) =>
      getUserByAuthIdAndOrganizationMock(...args),
    getUserOrganizations: (...args: unknown[]) => getUserOrganizationsMock(...args),
    getById: vi.fn(),
  },
}));

vi.mock('@/lib/auth-utils', () => ({ updateLastLogin: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/storage/organization-storage', () => ({ setCurrentOrganizationId: vi.fn() }));
vi.mock('@/lib/storage/role-storage', () => ({ setCurrentRole: vi.fn() }));

const syncLocaleMock = vi.fn();
vi.mock('@/lib/services/locale/locale-preference-client', () => ({
  syncLocaleAfterSignIn: (...args: unknown[]) => syncLocaleMock(...args),
}));

function makeOrganization(organizationId: string) {
  return {
    organization_id: organizationId,
    role: ['organizer'],
    status: 'active',
    organization: { id: organizationId, company_name: 'Test Reizen' },
  };
}

function useHarness() {
  const [state, setState] = useState<LoginState>({
    ...INITIAL_LOGIN_STATE,
    email: 'user@test.nl',
    password: 'secret123',
  });
  const captcha = useCaptchaChallenge();
  return { state, handlers: useLoginHandlers(state, setState, captcha) };
}

function submitEvent(): React.FormEvent {
  return { preventDefault: vi.fn() } as unknown as React.FormEvent;
}

async function renderIn(renderedLocale: EnabledLocale) {
  return renderHook(() => useHarness(), { wrapper: await intlWrapper(renderedLocale) });
}

function setBrowserLanguages(languages: string[]) {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages);
}

beforeEach(() => {
  usersTableRows = [{ role: ['organizer'], login_app_id: null }];
  signInMock.mockReset().mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
  getUserOrganizationsMock.mockReset().mockResolvedValue([makeOrganization('org-1')]);
  getUserByAuthIdAndOrganizationMock
    .mockReset()
    .mockResolvedValue({ status: 'active', role: 'organizer' });
  syncLocaleMock.mockReset().mockResolvedValue('nl');
  router.push.mockClear();
  openPageInNewLanguage.mockClear();
  window.history.replaceState(null, '', '/login');
  setBrowserLanguages(['nl-NL']);
});

afterEach(() => vi.restoreAllMocks());

async function signIn(result: { current: ReturnType<typeof useHarness> }) {
  await act(async () => {
    await result.current.handlers.handleLogin(submitEvent());
  });
}

describe('language after sign-in: the saved language is not the one on screen', () => {
  it('opens the dashboard with a full navigation for a normal organizer', async () => {
    syncLocaleMock.mockResolvedValue('en');
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(openPageInNewLanguage).toHaveBeenCalledWith('/dashboard');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('does the same on the way to the admin organisation picker', async () => {
    syncLocaleMock.mockResolvedValue('ar');
    usersTableRows = [{ role: ['admin'], login_app_id: null }];
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(openPageInNewLanguage).toHaveBeenCalledWith('/select-organization');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('does the same after the second factor step', async () => {
    syncLocaleMock.mockResolvedValue('en');
    signInMock.mockResolvedValue({ ok: true, data: { id: 'auth-1' } });
    const { result } = await renderIn('nl');
    await signIn(result);
    openPageInNewLanguage.mockClear();

    await act(async () => {
      await result.current.handlers.handleSecondFactorSubmit(submitEvent());
    });
    expect(openPageInNewLanguage).toHaveBeenCalledWith('/dashboard');
  });

  it('does the same after the organisation chooser of a user with several organisations', async () => {
    syncLocaleMock.mockResolvedValue('en');
    getUserOrganizationsMock.mockResolvedValue([
      makeOrganization('org-1'),
      makeOrganization('org-2'),
    ]);
    const { result } = await renderIn('nl');
    await signIn(result);
    expect(openPageInNewLanguage).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.handlers.handleOrganizationSelect('org-2');
    });
    expect(openPageInNewLanguage).toHaveBeenCalledWith('/dashboard');
    expect(router.push).not.toHaveBeenCalled();
  });

  it('keeps a safe next target', async () => {
    syncLocaleMock.mockResolvedValue('en');
    window.history.replaceState(null, '', '/login?next=/dashboard/organisator/boekingen');
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(openPageInNewLanguage).toHaveBeenCalledWith('/dashboard/organisator/boekingen');
  });

  it('automatic mode follows the browser language', async () => {
    syncLocaleMock.mockResolvedValue('automatic');
    setBrowserLanguages(['en-GB']);
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(openPageInNewLanguage).toHaveBeenCalledWith('/dashboard');
  });
});

describe('language after sign-in: nothing changes', () => {
  it('uses the client navigation when the saved language is the one on screen', async () => {
    syncLocaleMock.mockResolvedValue('nl');
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(openPageInNewLanguage).not.toHaveBeenCalled();
  });

  it('automatic mode in the language of the browser keeps the client navigation', async () => {
    syncLocaleMock.mockResolvedValue('automatic');
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(openPageInNewLanguage).not.toHaveBeenCalled();
  });

  it('a failed language sync keeps the client navigation', async () => {
    syncLocaleMock.mockResolvedValue(null);
    const { result } = await renderIn('nl');
    await signIn(result);

    expect(router.push).toHaveBeenCalledWith('/dashboard');
    expect(openPageInNewLanguage).not.toHaveBeenCalled();
  });
});
