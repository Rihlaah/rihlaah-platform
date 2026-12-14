import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703 (CONTRACT section 3): the language of an e-mail comes from the
// service-role RPC resolve_recipient_locale (preferred -> last resolved ->
// organisation default -> 'en'); the platform maps a not-enabled code to 'en'.

const rpcMock = vi.hoisted(() => vi.fn());
const defaultLocaleMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: () => ({ rpc: rpcMock }) }));
vi.mock('@/lib/repositories/locale/organization-locale-repository', () => ({
  findOrganizationDefaultLocale: defaultLocaleMock,
}));

const { resolveRecipientLocale } =
  await import('@/lib/repositories/locale/recipient-locale-repository');

beforeEach(() => {
  rpcMock.mockReset();
  defaultLocaleMock.mockReset().mockResolvedValue(null);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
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

  describe('when the lookup fails', () => {
    it('sends in the organisation default when it is known', async () => {
      rpcMock.mockResolvedValue({ data: null, error: { code: '42883' } });
      defaultLocaleMock.mockResolvedValue('ar');

      expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('ar');
      expect(defaultLocaleMock).toHaveBeenCalledWith('org-1');
    });

    it('sends in Dutch when the organisation default is not known either', async () => {
      rpcMock.mockResolvedValue({ data: null, error: { code: '42883' } });

      expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('nl');
    });

    it('sends in Dutch without an organisation and does not look one up', async () => {
      rpcMock.mockResolvedValue({ data: null, error: { code: '42883' } });

      expect(await resolveRecipientLocale({ organizationId: null })).toBe('nl');
      expect(defaultLocaleMock).not.toHaveBeenCalled();
    });

    it('treats a thrown error like a failed lookup and logs it', async () => {
      rpcMock.mockRejectedValue(new Error('network down'));
      defaultLocaleMock.mockResolvedValue('en');

      expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('en');
      expect(console.error).toHaveBeenCalled();
    });

    it('maps a supported but not enabled organisation default to English', async () => {
      rpcMock.mockResolvedValue({ data: null, error: { code: '42883' } });
      defaultLocaleMock.mockResolvedValue('de');

      expect(await resolveRecipientLocale({ organizationId: 'org-1' })).toBe('en');
    });
  });
});
