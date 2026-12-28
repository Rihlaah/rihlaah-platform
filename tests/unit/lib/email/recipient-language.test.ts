import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #703: the language step every sender uses.

const resolveLocaleMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/repositories/locale/recipient-locale-repository', () => ({
  resolveRecipientLocale: resolveLocaleMock,
}));

const { groupRecipientsByLanguage, resolveEmailLanguage } =
  await import('@/lib/email/recipient-language');

beforeEach(() => {
  resolveLocaleMock.mockReset();
});

describe('resolveEmailLanguage', () => {
  it('turns the resolved locale into the translator of that language', async () => {
    resolveLocaleMock.mockResolvedValue('ar');

    const language = await resolveEmailLanguage({ organizationId: 'org-1', email: 'a@b.test' });

    expect(language.locale).toBe('ar');
    expect(language.translate('layout.help')).toBe('هل تحتاج إلى مساعدة؟ نحن هنا دائما لخدمتك!');
    expect(resolveLocaleMock).toHaveBeenCalledWith({ organizationId: 'org-1', email: 'a@b.test' });
  });
});

describe('groupRecipientsByLanguage', () => {
  const customer = {
    address: 'customer@example.test',
    role: 'to' as const,
    query: { organizationId: 'org-1', email: 'customer@example.test' },
  };
  const office = {
    address: 'office@alnoor.test',
    role: 'cc' as const,
    query: { organizationId: 'org-1', email: 'office@alnoor.test' },
  };

  function localesByAddress(map: Record<string, string>) {
    resolveLocaleMock.mockImplementation(async ({ email }: { email: string }) => map[email]);
  }

  it('keeps recipients with the same language in one send, copies stay copies', async () => {
    localesByAddress({ 'customer@example.test': 'nl', 'office@alnoor.test': 'nl' });

    const groups = await groupRecipientsByLanguage([customer, office]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ to: [customer.address], cc: [office.address] });
    expect(groups[0].language.locale).toBe('nl');
  });

  it('splits recipients in two languages into two sends', async () => {
    localesByAddress({ 'customer@example.test': 'ar', 'office@alnoor.test': 'nl' });

    const groups = await groupRecipientsByLanguage([customer, office]);

    expect(groups.map((group) => group.language.locale)).toEqual(['ar', 'nl']);
    expect(groups[0]).toMatchObject({ to: [customer.address], cc: [] });
    expect(groups[1]).toMatchObject({ to: [office.address], cc: [] });
  });

  it('gives a group that only holds copies a main recipient', async () => {
    localesByAddress({ 'customer@example.test': 'en', 'office@alnoor.test': 'ar' });

    const [, copyGroup] = await groupRecipientsByLanguage([customer, office]);

    expect(copyGroup.to).toEqual([office.address]);
    expect(copyGroup.cc).toEqual([]);
  });

  it('asks the language of every recipient on its own', async () => {
    localesByAddress({ 'customer@example.test': 'en', 'office@alnoor.test': 'en' });

    await groupRecipientsByLanguage([customer, office]);

    expect(resolveLocaleMock).toHaveBeenCalledTimes(2);
  });
});
