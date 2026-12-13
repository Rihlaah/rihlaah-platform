import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703 (CONTRACT section 3): the language of an e-mail comes from the
// service-role RPC resolve_recipient_locale (preferred -> last resolved ->
// organisation default -> 'en'); the platform maps a not-enabled code to 'en'.

const rpcMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));

const { resolveRecipientLocale } =
  await import('@/lib/repositories/locale/recipient-locale-repository');

beforeEach(() => {
  rpcMock.mockReset();
});

describe('resolveRecipientLocale', () => {
  it('passes the organisation, login and e-mail to the RPC', async () => {
    rpcMock.mockResolvedValue({ data: 'ar', error: null });

    expect(
      await resolveRecipientLocale({
        organizationId: 'org-1',
        authUserId: 'user-1',
        email: 'a@b.test',
      }),
    ).toBe('ar');
    expect(rpcMock).toHaveBeenCalledWith('resolve_recipient_locale', {
      p_organization_id: 'org-1',
      p_auth_user_id: 'user-1',
      p_email: 'a@b.test',
    });
  });

  it('sends null for what the caller does not know', async () => {
    rpcMock.mockResolvedValue({ data: 'nl', error: null });

    expect(await resolveRecipientLocale({ organizationId: null })).toBe('nl');
    expect(rpcMock).toHaveBeenCalledWith('resolve_recipient_locale', {
      p_organization_id: null,
      p_auth_user_id: null,
      p_email: null,
    });
  });

  it('maps a supported but not enabled language to English', async () => {
    rpcMock.mockResolvedValue({ data: 'de', error: null });

    expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('en');
  });

  it('falls back to English when the RPC fails', async () => {
    rpcMock.mockResolvedValue({ data: null, error: { code: '42883' } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('en');
  });
});
