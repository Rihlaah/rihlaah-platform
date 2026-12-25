import { beforeEach, describe, expect, it, vi } from 'vitest';

import { hashActivationToken } from '@/lib/activation/activation-token';
import {
  findOrganizationActivationStatus,
  isSubjectActivated,
  issueActivationLink,
  issueActivationLinkForAuthUser,
} from '@/lib/services/auth/account-activation-service';

const repository = vi.hoisted(() => ({
  findActivationSubjectById: vi.fn(),
  findActivationSubjectByAuthUser: vi.fn(),
  hasAuthUserSignedIn: vi.fn(),
  hasUsedActivationToken: vi.fn(),
  storeActivationTokenHash: vi.fn(),
}));

vi.mock('@/lib/repositories/account-activation-repository', () => repository);
vi.mock('@/lib/repositories/platform-login-repository', () => ({
  isPlatformLogin: async () => false,
}));

const SUBJECT = {
  id: 'user-1',
  auth_user_id: 'auth-1',
  organization_id: 'org-1',
  last_login: null,
};

describe('account activation service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.rihlaah.com');
    repository.hasAuthUserSignedIn.mockResolvedValue(false);
    repository.hasUsedActivationToken.mockResolvedValue(false);
    repository.storeActivationTokenHash.mockResolvedValue({ expiresAt: '2026-12-10T00:00:00Z' });
  });

  it('issues an /activeren link and stores only the hash of its token', async () => {
    repository.findActivationSubjectById.mockResolvedValue(SUBJECT);

    const result = await issueActivationLink('user-1');

    expect(result.kind).toBe('issued');
    if (result.kind !== 'issued') {
      return;
    }
    const token = new URL(result.link).searchParams.get('token')!;
    expect(result.link).toMatch(/^https:\/\/app\.rihlaah\.com\/activeren\?token=/);
    expect(result.link).not.toContain('/auth/v1/verify');
    expect(repository.storeActivationTokenHash).toHaveBeenCalledWith(
      'user-1',
      hashActivationToken(token),
    );
    expect(result.expiresAt).toBe('2026-12-10T00:00:00Z');
  });

  it('never issues a link to an account that already signed in', async () => {
    repository.findActivationSubjectById.mockResolvedValue(SUBJECT);
    repository.hasAuthUserSignedIn.mockResolvedValue(true);

    expect(await issueActivationLink('user-1')).toEqual({ kind: 'already_activated' });
    expect(repository.storeActivationTokenHash).not.toHaveBeenCalled();
  });

  it('answers not_found for an unknown users row', async () => {
    repository.findActivationSubjectByAuthUser.mockResolvedValue(null);

    expect(await issueActivationLinkForAuthUser('auth-x', 'org-1')).toEqual({ kind: 'not_found' });
  });

  it.each([
    ['last_login is set', { ...SUBJECT, last_login: '2026-11-01T00:00:00Z' }, false, false],
    ['the auth user signed in', SUBJECT, true, false],
    ['an activation token was used', SUBJECT, false, true],
  ])('counts the account as activated when %s', async (_label, subject, signedIn, usedToken) => {
    repository.hasAuthUserSignedIn.mockResolvedValue(signedIn);
    repository.hasUsedActivationToken.mockResolvedValue(usedToken);

    expect(await isSubjectActivated(subject)).toBe(true);
  });

  it('counts a fresh account as not activated', async () => {
    expect(await isSubjectActivated(SUBJECT)).toBe(false);
  });
});

describe('findOrganizationActivationStatus', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repository.hasAuthUserSignedIn.mockResolvedValue(false);
    repository.hasUsedActivationToken.mockResolvedValue(false);
  });

  it('reports the status of a user of the organization', async () => {
    repository.findActivationSubjectById.mockResolvedValue(SUBJECT);

    expect(await findOrganizationActivationStatus('user-1', 'org-1')).toEqual({
      activated: false,
    });
  });

  it('answers null for a user of another organization', async () => {
    repository.findActivationSubjectById.mockResolvedValue(SUBJECT);

    expect(await findOrganizationActivationStatus('user-1', 'org-2')).toBeNull();
    expect(repository.hasAuthUserSignedIn).not.toHaveBeenCalled();
  });
});
