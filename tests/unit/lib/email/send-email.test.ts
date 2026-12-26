import { beforeEach, describe, expect, it, vi } from 'vitest';

import { displayNameOf, sendEmail } from '@/lib/email/send-email';

const { defaultSend, ownSend, getSenderMock, ResendMock } = vi.hoisted(() => {
  const ownSend = vi.fn();
  return {
    defaultSend: vi.fn(),
    ownSend,
    getSenderMock: vi.fn(),
    ResendMock: vi.fn(function () {
      return { emails: { send: ownSend } };
    }),
  };
});

vi.mock('resend', () => ({ Resend: ResendMock }));
vi.mock('@/lib/email/client', () => ({
  resend: { emails: { send: defaultSend } },
  withLoadTestSuppression: (emails: unknown) => emails,
}));
vi.mock('@/lib/email/organization-sender', () => ({ getOrganizationSender: getSenderMock }));

const payload = {
  from: 'Acme Reizen <notifications@mail.rihlaah.com>',
  to: ['a@example.test'],
  subject: 'Hello',
  html: '<p>x</p>',
};

describe('sendEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    defaultSend.mockResolvedValue({ data: { id: 'default' }, error: null });
    ownSend.mockResolvedValue({ data: { id: 'own' }, error: null });
  });

  it('sends through Rihlaah when the organisation has no own sender', async () => {
    getSenderMock.mockResolvedValue(null);
    await sendEmail('org-1', payload);
    expect(defaultSend).toHaveBeenCalledWith(payload);
    expect(ResendMock).not.toHaveBeenCalled();
  });

  it('sends through Rihlaah without an organisation id, without a lookup', async () => {
    await sendEmail(null, payload);
    expect(getSenderMock).not.toHaveBeenCalled();
    expect(defaultSend).toHaveBeenCalledWith(payload);
  });

  it("uses the organisation's key and address, keeping the display name", async () => {
    getSenderMock.mockResolvedValue({
      apiKey: 're_own',
      fromAddress: 'info@acme.nl',
      fromName: null,
    });
    await sendEmail('org-1', payload);
    expect(ResendMock).toHaveBeenCalledWith('re_own');
    expect(ownSend).toHaveBeenCalledWith({ ...payload, from: 'Acme Reizen <info@acme.nl>' });
    expect(defaultSend).not.toHaveBeenCalled();
  });

  it('prefers the configured display name', async () => {
    getSenderMock.mockResolvedValue({
      apiKey: 're_own',
      fromAddress: 'info@acme.nl',
      fromName: 'Acme',
    });
    await sendEmail('org-1', payload);
    expect(ownSend.mock.calls[0]?.[0].from).toBe('Acme <info@acme.nl>');
  });

  it('keeps a name with a comma one name in front of the own address', async () => {
    getSenderMock.mockResolvedValue({
      apiKey: 're_own',
      fromAddress: 'info@acme.nl',
      fromName: null,
    });
    await sendEmail('org-1', { ...payload, from: '"Acme, Hajj" <notifications@mail.rihlaah.com>' });
    expect(ownSend.mock.calls[0]?.[0].from).toBe('"Acme, Hajj" <info@acme.nl>');
  });

  it('does not fall back to Rihlaah when the lookup fails', async () => {
    getSenderMock.mockRejectedValue(new Error('lookup failed'));
    await expect(sendEmail('org-1', payload)).rejects.toThrow('lookup failed');
    expect(defaultSend).not.toHaveBeenCalled();
  });
});

describe('displayNameOf', () => {
  it('reads plain and quoted display names', () => {
    expect(displayNameOf('Acme <a@b.nl>')).toBe('Acme');
    expect(displayNameOf('"Demo Travel" <a@b.nl>')).toBe('Demo Travel');
    expect(displayNameOf('a@b.nl')).toBe('a@b.nl');
  });
});
