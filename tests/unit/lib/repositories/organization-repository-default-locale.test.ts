import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the organisation's default language is saved through the normal
// organisation update, and only an enabled language is accepted.

const updateMock = vi.hoisted(() => vi.fn());

vi.mock('@/lib/supabase/client', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ single: async () => ({ data: { status: 'active' }, error: null }) }),
      }),
      update: (payload: Record<string, unknown>) => {
        updateMock(payload);
        return {
          eq: () => ({
            select: () => ({ single: async () => ({ data: { id: 'org-1' }, error: null }) }),
          }),
        };
      },
    }),
  },
}));
vi.mock('@/lib/repositories/organizer-repository', () => ({ organizerService: {} }));
vi.mock('@/lib/repositories/subscription-repository', () => ({
  organizationSubscriptionService: {},
  subscriptionPlanService: {},
}));

const { organizationService } = await import('@/lib/repositories/organization-repository');

beforeEach(() => {
  updateMock.mockReset();
});

describe('organizationService.update and the default language', () => {
  it('writes default_locale', async () => {
    await organizationService.update('org-1', { defaultLocale: 'ar' });

    expect(updateMock).toHaveBeenCalledWith(expect.objectContaining({ default_locale: 'ar' }));
  });

  it('leaves default_locale out when the form does not change it', async () => {
    await organizationService.update('org-1', { company_name: 'Acme' });

    expect(updateMock.mock.calls[0][0].default_locale).toBeUndefined();
  });

  it('refuses a language that is not enabled', async () => {
    await expect(organizationService.update('org-1', { defaultLocale: 'de' })).rejects.toThrow(
      'INVALID_DEFAULT_LOCALE',
    );
    expect(updateMock).not.toHaveBeenCalled();
  });
});
