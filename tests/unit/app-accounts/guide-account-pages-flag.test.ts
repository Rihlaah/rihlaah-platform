import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createGuide } from '@/lib/services/guide/guide-creation-orchestrator';
import { GUIDE_MESSAGES } from '@/lib/services/guide/guide-messages';

// Card #819: the page needs to tell "added, no mail" apart from a plain add.

const mocks = vi.hoisted(() => ({ sendGuideEmail: vi.fn() }));

vi.mock('@/lib/supabase/server', () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: async () => ({ data: { user: { id: 'auth-1' } }, error: null }) },
  }),
}));
vi.mock('@/lib/auth/organizer-caller', () => ({
  resolveOrganizerCaller: async () => ({
    actorId: 'user-1',
    organizationId: 'org-1',
    roles: ['organizer'],
  }),
}));
vi.mock('@/lib/auth/provision-account', () => ({
  provisionAccount: async () => ({ authUserId: 'auth-2', neverSignedIn: true, appId: 'app-a' }),
  ProvisionAccountError: class extends Error {},
}));
vi.mock('@/lib/services/auth/provisioned-login', () => ({
  withLoginRollback: async () => 'guide-1',
}));
vi.mock('@/lib/services/guide/guide-email-handler', () => ({
  sendGuideEmail: mocks.sendGuideEmail,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: vi.fn() }));

const FORM = { email: 'g@example.test', first_name: 'G', last_name: 'H' };

beforeEach(() => {
  vi.clearAllMocks();
});

describe('createGuide, account pages', () => {
  it('flags a guide added without an activation mail', async () => {
    mocks.sendGuideEmail.mockResolvedValue(GUIDE_MESSAGES.addedWithoutAccountPages);

    await expect(createGuide('org-1', FORM)).resolves.toEqual({
      success: true,
      message: GUIDE_MESSAGES.addedWithoutAccountPages,
      guideId: 'guide-1',
      accountPagesMissing: true,
    });
  });

  it('adds no flag to a plain add', async () => {
    mocks.sendGuideEmail.mockResolvedValue(GUIDE_MESSAGES.added);

    await expect(createGuide('org-1', FORM)).resolves.toEqual({
      success: true,
      message: GUIDE_MESSAGES.added,
      guideId: 'guide-1',
    });
  });
});
