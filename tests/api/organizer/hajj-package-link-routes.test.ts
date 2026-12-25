import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Cards #769 and #830: asking one customer, or every customer a step applies to, for the package
// (step 1) or the details (step 2). The token goes into the mail only, and a mail that did not go out
// is not stamped.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  countHajjRequestRecipients: vi.fn(),
  listHajjRequestRecipients: vi.fn(),
  issueHajjAccessToken: vi.fn(),
  stampHajjRequest: vi.fn(),
  hajjPackageLink: vi.fn(),
  sendHajjPackageRequest: vi.fn(),
  getOrganizationBranding: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/services/organizer/organizer-auth', () => ({
  authenticateOrganizer: mocks.authenticateOrganizer,
}));
vi.mock('@/lib/supabase/bearer', () => ({ createBearerUserClient: mocks.createBearerUserClient }));
vi.mock('@/lib/repositories/hajj-dashboard-repository', () => ({
  fetchOrganizationHajjEnabled: mocks.fetchOrganizationHajjEnabled,
  fetchHajjSeasonRows: mocks.fetchHajjSeasonRows,
}));
vi.mock('@/lib/repositories/hajj-dashboard-action-repository', () => ({
  fetchHajjActionRegistration: mocks.fetchHajjActionRegistration,
}));
vi.mock('@/lib/repositories/hajj-dashboard-package-repository', () => ({
  countHajjRequestRecipients: mocks.countHajjRequestRecipients,
  listHajjRequestRecipients: mocks.listHajjRequestRecipients,
  issueHajjAccessToken: mocks.issueHajjAccessToken,
  stampHajjRequest: mocks.stampHajjRequest,
}));
vi.mock('@/lib/services/hajj-package-link/package-link', () => ({
  hajjPackageLink: mocks.hajjPackageLink,
}));
vi.mock('@/lib/email/hajj-package-request', () => ({
  sendHajjPackageRequest: mocks.sendHajjPackageRequest,
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: mocks.getOrganizationBranding,
}));

const single = await import('@/app/api/organizer/hajj/registrations/[id]/package-link/route');
const bulk = await import('@/app/api/organizer/hajj/registrations/package-links/route');

const ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const TOKEN = 'secret-token-value';
const CONTEXT = { params: Promise.resolve({ id: ID }) };
const BASE = 'https://platform.test/api/organizer/hajj/registrations';
const NOT_SENT = 'De e-mail kon niet worden verzonden. Probeer het later opnieuw.';
const LINK_GONE =
  'De e-mail kon niet worden verzonden. De eerder verstuurde link werkt niet meer: stuur de link opnieuw.';
/** A request that went out before: the customer has a link. */
const MAILED_BEFORE = { package_check_requested_at: '2026-12-20T10:00:00Z' };

function registration(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    status: 'new',
    registration_number: `HAJ-${id}`,
    contact_first_name: 'Aisha',
    contact_last_name: 'Jansen',
    contact_email: `${id}@example.com`,
    package_check_requested_at: null,
    package_reminder_count: 0,
    details_requested_at: null,
    details_reminder_count: 0,
    season: { slug: 'hadj-2027', label: 'Hadj 2027', expected_start_date: '2027-05-10' },
    ...overrides,
  };
}

function post(url: string, body?: unknown): NextRequest {
  return new NextRequest(url, {
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: JSON.stringify(body ?? {}),
  });
}

const callOne = (step = 'package_check') =>
  single.POST(post(`${BASE}/${ID}/package-link`, { step }), CONTEXT);
const callBulk = (after: string | null, step = 'package_check') =>
  bulk.POST(post(`${BASE}/package-links`, { season: 'hadj-2027', step, after }));

/** The answer, without waiting out the pause before a second try. */
async function answered<T>(pending: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return pending;
}

const sendOne = (step?: string) => answered(callOne(step));
const sendBulk = (after: string | null = null, step?: string) => answered(callBulk(after, step));

let logged: unknown[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void logged.push(...args.map(String)));
  }
  mocks.authenticateOrganizer.mockResolvedValue({ userId: 'u', organizationId: 'org-1' });
  mocks.fetchOrganizationHajjEnabled.mockResolvedValue(true);
  mocks.fetchHajjSeasonRows.mockResolvedValue([{ id: 'season-1', slug: 'hadj-2027' }]);
  mocks.fetchHajjActionRegistration.mockResolvedValue(registration(ID));
  mocks.issueHajjAccessToken.mockResolvedValue({ ok: true, data: TOKEN });
  mocks.hajjPackageLink.mockImplementation(async ({ token }) => `https://x.test/p?token=${token}`);
  mocks.getOrganizationBranding.mockResolvedValue({ branding: { companyName: 'Al Noor' } });
  mocks.sendHajjPackageRequest.mockResolvedValue({ success: true });
});

afterEach(() => vi.useRealTimers());

describe('POST one package link', () => {
  it('issues a token, mails the link and stamps the registration', async () => {
    const response = await sendOne();
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).not.toContain(TOKEN);
    expect(mocks.fetchHajjActionRegistration.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.issueHajjAccessToken.mock.invocationCallOrder[0],
    );
    expect(mocks.hajjPackageLink).toHaveBeenCalledWith({
      organizationId: 'org-1',
      seasonSlug: 'hadj-2027',
      token: TOKEN,
    });
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledWith({
      to: `${ID}@example.com`,
      organizationId: 'org-1',
      props: {
        branding: { companyName: 'Al Noor' },
        contactName: 'Aisha Jansen',
        registrationNumber: `HAJ-${ID}`,
        // Named as on the season page and in the other hajj mails.
        seasonLabel: 'Hadj mei 2027',
        packageUrl: `https://x.test/p?token=${TOKEN}`,
        step: 'package_check',
        reminder: false,
      },
    });
    expect(mocks.stampHajjRequest).toHaveBeenCalledWith({
      registrationId: ID,
      organizationId: 'org-1',
      step: 'package_check',
    });
  });

  it.each([
    ['a refused mail', () => mocks.sendHajjPackageRequest.mockResolvedValue({ success: false })],
    ['a failing link', () => mocks.hajjPackageLink.mockRejectedValue(new Error(`no ${TOKEN}`))],
  ])('does not stamp after %s, and keeps the token out of logs', async (_label, fail) => {
    fail();

    const response = await sendOne();
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.code).toBe('MAIL_NOT_SENT');
    expect(body.error).toBe(NOT_SENT);
    expect(mocks.stampHajjRequest).not.toHaveBeenCalled();
    expect(JSON.stringify([body, logged])).not.toContain(TOKEN);
  });

  // Issuing the token ended the customer's previous link, so one failed delivery is not the end.
  it.each([
    ['is refused', () => mocks.sendHajjPackageRequest.mockResolvedValueOnce({ success: false })],
    ['throws', () => mocks.sendHajjPackageRequest.mockRejectedValueOnce(new Error(`no ${TOKEN}`))],
  ])('tries a mail that %s once more, with the same link', async (_label, failOnce) => {
    failOnce();

    const response = await sendOne();

    expect(response.status).toBe(200);
    expect(mocks.issueHajjAccessToken).toHaveBeenCalledTimes(1);
    const [first, second] = mocks.sendHajjPackageRequest.mock.calls;
    expect(second).toEqual(first);
    expect(mocks.stampHajjRequest).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logged)).not.toContain(TOKEN);
  });

  it('waits a moment before the second try, and gives up after it', async () => {
    mocks.sendHajjPackageRequest.mockResolvedValue({ success: false });

    const pending = callOne();
    await vi.advanceTimersByTimeAsync(1_400);
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledTimes(1);
    const response = await answered(pending);

    expect(response.status).toBe(502);
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['a request went out', MAILED_BEFORE],
    ['a reminder went out', { package_reminder_count: 1 }],
    ['the details were asked', { details_requested_at: '2026-12-21T10:00:00Z' }],
  ])('says the earlier link is gone when %s before', async (_label, before) => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(registration(ID, before));
    mocks.sendHajjPackageRequest.mockResolvedValue({ success: false });

    const response = await sendOne();
    const body = await response.json();

    expect(response.status).toBe(502);
    expect(body.error).toBe(LINK_GONE);
  });

  it.each(['converted', 'cancelled'])('sends nothing for a %s registration', async (status) => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(registration(ID, { status }));

    expect((await sendOne()).status).toBe(409);
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
    expect(mocks.sendHajjPackageRequest).not.toHaveBeenCalled();
  });

  it('sends nothing for a registration the organiser cannot read, or with the module off', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(null);
    expect((await sendOne()).status).toBe(404);

    mocks.fetchOrganizationHajjEnabled.mockResolvedValue(false);
    expect((await sendOne()).status).toBe(409);
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  it('asks for the details once the package is known', async () => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(
      registration(ID, { status: 'package_bought' }),
    );

    expect((await sendOne('details')).status).toBe(200);
    expect(mocks.sendHajjPackageRequest.mock.calls[0][0].props.step).toBe('details');
    expect(mocks.stampHajjRequest).toHaveBeenCalledWith(
      expect.objectContaining({ step: 'details' }),
    );
  });

  // The page was loaded before the customer answered: never the other mail.
  it.each([
    ['package_bought', 'package_check'],
    ['new', 'details'],
    ['new', 'nonsense'],
  ])('sends nothing when %s is asked for %s', async (status, step) => {
    mocks.fetchHajjActionRegistration.mockResolvedValue(registration(ID, { status }));

    const response = await sendOne(step);

    expect(response.status).toBe(409);
    expect((await response.json()).code).toBe('INVALID_STATUS_CHANGE');
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  it('passes on that the module was switched off meanwhile', async () => {
    mocks.issueHajjAccessToken.mockResolvedValue({ ok: false, code: 'HAJJ_MODULE_DISABLED' });

    const response = await sendOne();

    expect((await response.json()).code).toBe('HAJJ_MODULE_DISABLED');
    expect(mocks.sendHajjPackageRequest).not.toHaveBeenCalled();
  });
});

describe('bulk package links', () => {
  const many = (count: number) =>
    Array.from({ length: count }, (_, index) => registration(`r${index + 10}`));

  it('counts the registrations of the season a step applies to, read as the organiser', async () => {
    mocks.countHajjRequestRecipients.mockResolvedValue(3);

    const response = await bulk.GET(
      new NextRequest(`${BASE}/package-links?season=hadj-2027&step=details`, {
        headers: { authorization: 'Bearer token' },
      }),
    );

    expect(await response.json()).toEqual({ count: 3 });
    expect(mocks.countHajjRequestRecipients).toHaveBeenCalledWith(mocks.createBearerUserClient(), {
      organizationId: 'org-1',
      seasonId: 'season-1',
      step: 'details',
    });
  });

  it('reports per registration and stamps only the mails that went out', async () => {
    mocks.listHajjRequestRecipients.mockResolvedValue(many(3));
    mocks.sendHajjPackageRequest
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValue({ success: false });
    mocks.issueHajjAccessToken
      .mockResolvedValueOnce({ ok: true, data: TOKEN })
      .mockResolvedValueOnce({ ok: true, data: TOKEN })
      .mockResolvedValueOnce({ ok: false, code: 'REGISTRATION_CLOSED' });

    const response = await sendBulk();

    expect(await response.json()).toEqual({
      results: [
        { id: 'r10', registrationNumber: 'HAJ-r10', outcome: 'sent' },
        { id: 'r11', registrationNumber: 'HAJ-r11', outcome: 'failed' },
        { id: 'r12', registrationNumber: 'HAJ-r12', outcome: 'skipped' },
      ],
      next: null,
    });
    expect(mocks.stampHajjRequest.mock.calls).toEqual([
      [{ registrationId: 'r10', organizationId: 'org-1', step: 'package_check' }],
    ]);
  });

  it('marks the failed registrations that had a link before', async () => {
    mocks.listHajjRequestRecipients.mockResolvedValue([
      registration('r1', MAILED_BEFORE),
      registration('r2'),
      registration('r3', MAILED_BEFORE),
    ]);
    mocks.sendHajjPackageRequest.mockImplementation(async ({ to }) => ({
      success: to === 'r3@example.com',
    }));

    const body = await (await sendBulk()).json();

    expect(body.results).toEqual([
      { id: 'r1', registrationNumber: 'HAJ-r1', outcome: 'failed', linkLost: true },
      { id: 'r2', registrationNumber: 'HAJ-r2', outcome: 'failed' },
      { id: 'r3', registrationNumber: 'HAJ-r3', outcome: 'sent' },
    ]);
  });

  it('sends a batch and says where the next one starts', async () => {
    mocks.listHajjRequestRecipients.mockResolvedValue(many(11));

    const response = await sendBulk('r05');
    const body = await response.json();

    expect(mocks.listHajjRequestRecipients).toHaveBeenCalledWith(mocks.createBearerUserClient(), {
      organizationId: 'org-1',
      seasonId: 'season-1',
      step: 'package_check',
      after: 'r05',
      limit: 11,
    });
    expect(body.results).toHaveLength(10);
    expect(body.next).toBe('r19');
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledTimes(10);
  });

  it('mails and stamps the details request', async () => {
    mocks.listHajjRequestRecipients.mockResolvedValue(many(1));

    await sendBulk(null, 'details');

    expect(mocks.listHajjRequestRecipients.mock.calls[0][1]).toMatchObject({ step: 'details' });
    expect(mocks.sendHajjPackageRequest.mock.calls[0][0].props.step).toBe('details');
    expect(mocks.stampHajjRequest.mock.calls[0][0]).toMatchObject({ step: 'details' });
  });

  it('refuses a request without a known step', async () => {
    expect((await sendBulk(null, 'nonsense')).status).toBe(422);
    expect(mocks.listHajjRequestRecipients).not.toHaveBeenCalled();
  });

  it('skips a registration without e-mail address', async () => {
    mocks.listHajjRequestRecipients.mockResolvedValue([registration('r1', { contact_email: '' })]);

    const body = await (await sendBulk()).json();

    expect(body.results[0].outcome).toBe('skipped');
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  it('sends nothing for a season that is not the organisation’s', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    expect((await sendBulk()).status).toBe(404);
    expect(mocks.listHajjRequestRecipients).not.toHaveBeenCalled();
  });
});
