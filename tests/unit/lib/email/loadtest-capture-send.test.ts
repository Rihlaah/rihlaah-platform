import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { sendEmail } from '@/lib/email/send-email';

// The whole suppressed path: sendEmail -> suppression proxy -> capture.
const { upload, providerSend, getSenderMock } = vi.hoisted(() => ({
  upload: vi.fn(),
  providerSend: vi.fn(),
  getSenderMock: vi.fn(),
}));

vi.mock('resend', () => ({
  Resend: vi.fn(function () {
    return { emails: { send: providerSend } };
  }),
}));
vi.mock('@/lib/email/organization-sender', () => ({ getOrganizationSender: getSenderMock }));
vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => ({ storage: { from: () => ({ upload }) } }),
}));

const payload = {
  from: 'Acme <notifications@mail-test.rihlaah.com>',
  to: ['lt-run-abc12-pilgrim-0001@loadtest.rihlaah.test'],
  subject: 'Hello',
  html: '<p>x</p>',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('RESEND_API_KEY', 're_test');
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  getSenderMock.mockResolvedValue(null);
  upload.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

async function stored() {
  await vi.waitFor(() => expect(upload).toHaveBeenCalled());
  return JSON.parse(await (upload.mock.calls[0][1] as Blob).text());
}

describe('a suppressed mail', () => {
  it('is kept with its category and never reaches the provider', async () => {
    const result = await sendEmail(null, payload, 'passport_expiry_alert');

    expect(result.data).toEqual({ id: 'suppressed-loadtest' });
    expect(providerSend).not.toHaveBeenCalled();
    expect(await stored()).toMatchObject({ category: 'passport_expiry_alert', html: '<p>x</p>' });
  });

  it("is kept with the organisation's own sender address", async () => {
    getSenderMock.mockResolvedValue({
      apiKey: 're_own',
      fromAddress: 'info@acme.test',
      fromName: null,
    });

    await sendEmail('org-1', payload, 'invoice');

    expect(await stored()).toMatchObject({ from: 'Acme <info@acme.test>', category: 'invoice' });
  });

  it('is answered before the storage does, also when the storage hangs', async () => {
    upload.mockReturnValue(new Promise(() => {}));

    await expect(sendEmail(null, payload)).resolves.toMatchObject({ error: null });
  });

  it('is not kept when a normal address is sent for real', async () => {
    providerSend.mockResolvedValue({ data: { id: 'real' }, error: null });

    await sendEmail(null, { ...payload, to: ['pilgrim@example.com'] }, 'invoice');

    expect(providerSend).toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });
});
