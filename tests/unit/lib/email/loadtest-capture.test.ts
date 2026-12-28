import { createElement } from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { captureSuppressedMail, tagMailCategory } from '@/lib/email/loadtest-capture';

const { upload, createBucket, from, getAdmin } = vi.hoisted(() => {
  const upload = vi.fn();
  const createBucket = vi.fn();
  const from = vi.fn(() => ({ upload }));
  const getAdmin = vi.fn(() => ({ storage: { from, createBucket } }));
  return { upload, createBucket, from, getAdmin };
});

vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: getAdmin }));

const ADDRESS = 'lt-run-abc12-pilgrim-0001@loadtest.rihlaah.test';
const DEVELOP_URL = 'https://xrbciziqiuxjadendhdg.supabase.co';
const PRODUCTION_URL = 'https://wtukjbzgkimqfrotrneg.supabase.co';
const NOW = new Date('2026-12-27T10:00:00.000Z');

const payload = () => ({
  from: 'Acme <notifications@mail-test.rihlaah.com>',
  to: [ADDRESS],
  replyTo: 'info@acme.test',
  subject: 'Paspoort',
  html: '<a href="https://acme.test/passport#token=abc">link</a>',
});

async function storedBody(call = 0) {
  return JSON.parse(await (upload.mock.calls[call][1] as Blob).text());
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  vi.stubEnv('VERCEL_ENV', 'preview');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', DEVELOP_URL);
  upload.mockResolvedValue({ error: null });
  createBucket.mockResolvedValue({ error: null });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('captureSuppressedMail', () => {
  it('stores the mail in the layout mail_content reads', async () => {
    const mail = payload();
    tagMailCategory(mail, 'passport_update_reminder');

    await captureSuppressedMail(mail);

    expect(from).toHaveBeenCalledWith('loadtest-mail');
    expect(upload.mock.calls[0][0]).toMatch(
      new RegExp(`^${ADDRESS}/${NOW.getTime()}-[0-9a-f-]{36}\\.json$`),
    );
    expect((upload.mock.calls[0][1] as Blob).type).toBe('application/json');
    expect(await storedBody()).toEqual({
      to: ADDRESS,
      from: mail.from,
      replyTo: 'info@acme.test',
      subject: 'Paspoort',
      html: mail.html,
      category: 'passport_update_reminder',
      time: NOW.toISOString(),
    });
  });

  it('renders a react mail and keeps an empty reply-to and no category', async () => {
    await captureSuppressedMail({
      from: 'a@acme.test',
      to: `Booker <${ADDRESS.toUpperCase()}>`,
      subject: 's',
      react: createElement('a', { href: 'https://acme.test/x' }, 'go'),
    });

    const stored = await storedBody();
    expect(stored.html).toContain('<a href="https://acme.test/x">go</a>');
    expect(stored).toMatchObject({ to: ADDRESS, replyTo: '', category: null });
  });

  it('stores one object per run address, cc included', async () => {
    const second = 'lt-run-abc12-guide-0002@loadtest.rihlaah.test';

    await captureSuppressedMail({ ...payload(), cc: [second] });

    expect(upload.mock.calls.map(([path]) => path.split('/')[0])).toEqual([ADDRESS, second]);
  });

  it.each([
    ['a normal address', { to: ['pilgrim@example.com'] }],
    ['a normal address next to a fixture one', { to: [ADDRESS, 'pilgrim@example.com'] }],
    ['a normal address in cc', { cc: ['pilgrim@example.com'] }],
    ['a normal address in bcc', { bcc: 'pilgrim@example.com' }],
    ['a sink address', { to: ['delivered+lt-local-1-1@resend.dev'] }],
    ['a fixture address outside a run', { to: ['lt-x@loadtest.rihlaah.test'] }],
  ])('stores nothing for %s', async (_label, recipients) => {
    await captureSuppressedMail({ ...payload(), ...recipients });

    expect(getAdmin).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it.each([
    ['a production deployment', 'production', DEVELOP_URL],
    ['the production database', 'preview', PRODUCTION_URL],
    ['an unknown database', 'preview', 'https://other.supabase.co'],
    ['no database address', 'preview', ''],
  ])('stores nothing on %s', async (_label, vercelEnv, url) => {
    vi.stubEnv('VERCEL_ENV', vercelEnv);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url);

    await captureSuppressedMail(payload());

    expect(getAdmin).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('makes the private bucket on first use and tries again', async () => {
    upload.mockResolvedValueOnce({ error: { message: 'Bucket not found' } });

    await captureSuppressedMail(payload());

    expect(createBucket).toHaveBeenCalledWith('loadtest-mail', { public: false });
    expect(upload).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['an upload error', () => upload.mockResolvedValue({ error: { message: 'denied' } })],
    ['a thrown error', () => upload.mockRejectedValue(new TypeError('fetch failed'))],
  ])('swallows %s and logs no mail text', async (_label, fail) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    fail();

    await expect(captureSuppressedMail(payload())).resolves.toBeUndefined();

    const logged = warn.mock.calls.flat().join(' ');
    expect(logged).toContain('[loadtest-capture]');
    expect(logged).not.toMatch(/token|Paspoort|@loadtest/);
    warn.mockRestore();
  });
});
