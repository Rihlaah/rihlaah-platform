import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Cards #769, #830 and #764: asking one customer, or the ones picked in the list, for the package
// (step 1) or the details (step 2). The token goes into the mail only, and a mail that did not go out
// is not stamped.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  fetchHajjRequestRecipient: vi.fn(),
  readMissingDetails: vi.fn(),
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
  fetchHajjRequestRecipient: mocks.fetchHajjRequestRecipient,
  issueHajjAccessToken: mocks.issueHajjAccessToken,
  stampHajjRequest: mocks.stampHajjRequest,
}));
vi.mock('@/lib/services/hajj-package-link/package-link', () => ({
  hajjPackageLink: mocks.hajjPackageLink,
}));
vi.mock('@/lib/services/hajj-package-request/missing-details', () => ({
  readMissingDetails: mocks.readMissingDetails,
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
const uuidOf = (number: number) => `11111111-1111-4111-8111-${String(number).padStart(12, '0')}`;
const callBulk = (body: object) => bulk.POST(post(`${BASE}/package-links`, body));

/** The answer, without waiting out the pause before a second try. */
async function answered<T>(pending: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return pending;
}

const sendOne = (step?: string) => answered(callOne(step));
const sendBulk = (registrationIds: string[], more: object = {}) =>
  answered(callBulk({ step: 'package_check', registrationIds, ...more }));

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
  mocks.readMissingDetails.mockResolvedValue({ isComplete: false, missing: [] });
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
  const ASKED_AT = '2026-12-20T10:00:00Z';
  const [ONE, TWO, THREE] = [uuidOf(1), uuidOf(2), uuidOf(3)] as [string, string, string];
  const known = (overrides: Record<string, Record<string, unknown> | null> = {}) =>
    mocks.fetchHajjRequestRecipient.mockImplementation(async (_client, { registrationId }) =>
      overrides[registrationId] === null
        ? null
        : registration(registrationId, overrides[registrationId] ?? {}),
    );
  const outcomes = async (response: Response) =>
    ((await response.json()).results as { outcome: string; reason?: string }[]).map((line) =>
      [line.outcome, line.reason].filter(Boolean).join(' '),
    );

  it('mails the picked registrations, read as the organiser, and stamps what went out', async () => {
    known();
    mocks.sendHajjPackageRequest
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValue({ success: false });

    const response = await sendBulk([ONE, TWO]);

    expect(await response.json()).toEqual({
      results: [
        { id: ONE, registrationNumber: `HAJ-${ONE}`, name: 'Aisha Jansen', outcome: 'sent' },
        { id: TWO, registrationNumber: `HAJ-${TWO}`, name: 'Aisha Jansen', outcome: 'failed' },
      ],
      remaining: [],
    });
    expect(mocks.fetchHajjRequestRecipient).toHaveBeenCalledWith(mocks.createBearerUserClient(), {
      registrationId: ONE,
      organizationId: 'org-1',
    });
    expect(mocks.stampHajjRequest.mock.calls).toEqual([
      [{ registrationId: ONE, organizationId: 'org-1', step: 'package_check' }],
    ]);
  });

  // The finding of card #764: everyone was mailed again with every bulk request.
  it('never mails someone again who was asked before, unless that was chosen', async () => {
    known({ [ONE]: { package_check_requested_at: ASKED_AT } });

    const body = await (await sendBulk([ONE])).json();
    expect(body.results[0]).toMatchObject({
      outcome: 'skipped',
      reason: 'already_asked',
      askedAt: ASKED_AT,
    });
    expect(mocks.sendHajjPackageRequest).not.toHaveBeenCalled();

    expect(await outcomes(await sendBulk([ONE], { includeAsked: true }))).toEqual(['sent']);
  });

  it('mails a registration that is named twice once', async () => {
    known();

    expect(await outcomes(await sendBulk([ONE, ONE]))).toEqual(['sent']);
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledTimes(1);
  });

  it('says why someone gets no package question', async () => {
    known({
      [ONE]: { status: 'package_bought' },
      [TWO]: { status: 'cancelled' },
      [THREE]: null,
      [uuidOf(4)]: { contact_email: '' },
      [uuidOf(5)]: { status: 'no_package' },
    });

    const response = await sendBulk([ONE, TWO, THREE, uuidOf(4), uuidOf(5)]);

    expect(await outcomes(response)).toEqual([
      'skipped package_reported',
      'skipped cancelled',
      'skipped not_found',
      'skipped no_email',
      'sent',
    ]);
  });

  it('asks for the details only while they are not complete', async () => {
    known({ [ONE]: { status: 'package_bought' }, [TWO]: { status: 'package_bought' } });
    mocks.readMissingDetails.mockImplementation(async (id: string) => ({
      isComplete: id === ONE,
      missing: [],
    }));

    const response = await sendBulk([ONE, TWO, THREE], { step: 'details' });

    expect(await outcomes(response)).toEqual([
      'skipped details_complete',
      'sent',
      'skipped package_not_reported',
    ]);
    expect(mocks.sendHajjPackageRequest.mock.calls[0]?.[0].props.step).toBe('details');
    expect(mocks.stampHajjRequest.mock.calls[0]?.[0]).toMatchObject({ step: 'details' });
  });

  it('goes on after one that fails', async () => {
    known();
    mocks.fetchHajjRequestRecipient.mockRejectedValueOnce(new Error('down'));
    mocks.issueHajjAccessToken.mockRejectedValueOnce(new Error('down'));

    expect(await outcomes(await sendBulk([ONE, TWO, THREE]))).toEqual(['failed', 'failed', 'sent']);
  });

  it('stops for everyone when the module was switched off meanwhile', async () => {
    known();
    mocks.issueHajjAccessToken.mockResolvedValue({ ok: false, code: 'HAJJ_MODULE_DISABLED' });

    const response = await sendBulk([ONE, TWO]);

    expect((await response.json()).code).toBe('HAJJ_MODULE_DISABLED');
    expect(mocks.issueHajjAccessToken).toHaveBeenCalledTimes(1);
  });

  it('gives back what it had no time for', async () => {
    known();
    mocks.sendHajjPackageRequest.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 25_000);
      return { success: true };
    });

    const body = await (await sendBulk([ONE, TWO, THREE])).json();

    expect(body.results).toHaveLength(2);
    expect(body.remaining).toEqual([THREE]);
  });

  it.each([
    ['an unknown step', { step: 'nonsense' }],
    ['no registration', { registrationIds: [] }],
    ['an id that is none', { registrationIds: ['x'] }],
    ['too many', { registrationIds: Array.from({ length: 201 }, (_, index) => uuidOf(index)) }],
  ])('refuses %s', async (_label, body) => {
    expect((await sendBulk([ONE], body)).status).toBe(422);
    expect(mocks.fetchHajjRequestRecipient).not.toHaveBeenCalled();
  });
});
