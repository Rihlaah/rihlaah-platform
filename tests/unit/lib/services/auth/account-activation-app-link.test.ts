import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  issueActivationLink,
  issueActivationLinkForAuthUser,
} from '@/lib/services/auth/account-activation-service';

// Card #819: the activation link of an app login opens the account pages of its app. Without
// those pages there is no token and no link: never the Rihlaah pages.

const repository = vi.hoisted(() => ({
  findActivationSubjectById: vi.fn(),
  findActivationSubjectByAuthUser: vi.fn(),
  hasAuthUserSignedIn: vi.fn(),
  hasUsedActivationToken: vi.fn(),
  storeActivationTokenHash: vi.fn(),
}));
const rpc = vi.hoisted(() => vi.fn());

vi.mock('@/lib/repositories/account-activation-repository', () => repository);
vi.mock('@/lib/repositories/platform-login-repository', () => ({
  isPlatformLogin: async () => false,
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc }) }));

const SUBJECT = {
  id: 'user-1',
  auth_user_id: 'auth-1',
  organization_id: 'org-1',
  last_login: null,
  login_app_id: 'demotravel',
};

const ROW = {
  app_id: 'demotravel',
  app_name: 'Demo Travel',
  account_pages_url: 'https://www.demotravel.nl/account/',
  android_store_url: 'https://play.google.com/store/apps/details?id=nl.demotravel.app',
  ios_store_url: null,
  link_scheme: 'nl.demotravel.app',
  api_host: 'api.demotravel.nl',
};

describe('activation link of an app login', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    repository.findActivationSubjectById.mockResolvedValue(SUBJECT);
    repository.findActivationSubjectByAuthUser.mockResolvedValue(SUBJECT);
    repository.hasAuthUserSignedIn.mockResolvedValue(false);
    repository.hasUsedActivationToken.mockResolvedValue(false);
    repository.storeActivationTokenHash.mockResolvedValue({ expiresAt: '2027-01-08T00:00:00Z' });
    rpc.mockResolvedValue({ data: ROW, error: null });
  });

  it('opens the account pages of the app of the login', async () => {
    const result = await issueActivationLink('user-1');

    expect(rpc).toHaveBeenCalledWith('login_account_pages', { p_auth_user_id: 'auth-1' });
    expect(result).toMatchObject({
      kind: 'issued',
      app: { appId: 'demotravel', appName: 'Demo Travel', apiHost: 'api.demotravel.nl' },
    });
    expect(result.kind === 'issued' && result.link).toMatch(
      /^https:\/\/www\.demotravel\.nl\/account\/activeren#token=[A-Za-z0-9_-]{43}$/,
    );
  });

  it('issues nothing and logs the app when it has no account pages', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    rpc.mockResolvedValue({ data: { ...ROW, account_pages_url: null }, error: null });

    const result = await issueActivationLinkForAuthUser('auth-1', 'org-1');

    expect(result).toEqual({ kind: 'account_pages_missing', appId: 'demotravel' });
    expect(repository.storeActivationTokenHash).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('account_pages_missing', { app_id: 'demotravel' });
    warn.mockRestore();
  });

  it('keeps the platform link while the backend has no account pages yet', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });

    const result = await issueActivationLink('user-1');

    expect(result).not.toHaveProperty('app');
    expect(result.kind === 'issued' && result.link).toContain(
      'https://app.rihlaah.com/activeren?token=',
    );
  });

  it('never guesses Rihlaah when the app cannot be read', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'down' } });

    await expect(issueActivationLink('user-1')).rejects.toThrow('login_account_pages');
    expect(repository.storeActivationTokenHash).not.toHaveBeenCalled();
  });

  it('keeps the platform link for a Rihlaah login, without asking', async () => {
    repository.findActivationSubjectById.mockResolvedValue({ ...SUBJECT, login_app_id: null });

    const result = await issueActivationLink('user-1');

    expect(rpc).not.toHaveBeenCalled();
    expect(result).not.toHaveProperty('app');
    expect(result.kind === 'issued' && result.link).toContain(
      'https://app.rihlaah.com/activeren?token=',
    );
  });
});
