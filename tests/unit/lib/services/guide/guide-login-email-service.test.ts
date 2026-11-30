import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  GuideLoginEmailError,
  updateGuideLoginEmail,
} from '@/lib/services/guide/guide-login-email-service';
import { GuideNotFoundError } from '@/lib/services/guide/guide-manage-service';

let guideRow: { organization_id: string | null; auth_user_id: string | null } | null;
let currentAuthEmail: string | undefined;
let updateError: { code?: string } | null;
const updateUserById = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: guideRow }) }) }),
    }),
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: { email: currentAuthEmail } } }),
        updateUserById: async (...args: unknown[]) => {
          updateUserById(...args);
          return { error: updateError };
        },
      },
    },
  }),
}));

describe('updateGuideLoginEmail', () => {
  beforeEach(() => {
    updateUserById.mockClear();
    guideRow = { organization_id: 'org-1', auth_user_id: 'auth-1' };
    currentAuthEmail = 'old@example.com';
    updateError = null;
  });

  it('updates auth.users with a normalised, confirmed email', async () => {
    await updateGuideLoginEmail('guide-1', ' New@Example.com ');
    expect(updateUserById).toHaveBeenCalledWith('auth-1', {
      email: 'new@example.com',
      email_confirm: true,
    });
  });

  it('repairs an account whose auth email differs even if guides.email already matches', async () => {
    currentAuthEmail = 'stale@example.com';
    await updateGuideLoginEmail('guide-1', 'new@example.com');
    expect(updateUserById).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the auth email is already correct', async () => {
    currentAuthEmail = 'new@example.com';
    await updateGuideLoginEmail('guide-1', 'new@example.com');
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('skips guides that never activated (no auth user)', async () => {
    guideRow = { organization_id: 'org-1', auth_user_id: null };
    await updateGuideLoginEmail('guide-1', 'new@example.com');
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('maps an email that belongs to another account to a 409', async () => {
    updateError = { code: 'email_exists' };
    await expect(updateGuideLoginEmail('guide-1', 'taken@example.com')).rejects.toMatchObject({
      name: 'GuideLoginEmailError',
      status: 409,
    });
  });

  it('surfaces other auth failures instead of swallowing them', async () => {
    updateError = { code: 'unexpected_failure' };
    await expect(updateGuideLoginEmail('guide-1', 'new@example.com')).rejects.toBeInstanceOf(
      GuideLoginEmailError,
    );
  });

  it('throws GuideNotFoundError for an unknown guide', async () => {
    guideRow = null;
    await expect(updateGuideLoginEmail('nope', 'new@example.com')).rejects.toBeInstanceOf(
      GuideNotFoundError,
    );
  });
});
