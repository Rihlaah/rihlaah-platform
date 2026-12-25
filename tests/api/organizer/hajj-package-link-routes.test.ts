import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #769: "Link (opnieuw) sturen" for one registration and "Vraag om pakketgegevens" for every
// new registration of a season. The token goes into the mail only, and a mail that did not go out
// is not stamped.

const mocks = vi.hoisted(() => ({
  authenticateOrganizer: vi.fn(),
  createBearerUserClient: vi.fn(),
  fetchOrganizationHajjEnabled: vi.fn(),
  fetchHajjSeasonRows: vi.fn(),
  fetchHajjActionRegistration: vi.fn(),
  countNewHajjRegistrations: vi.fn(),
  listNewHajjRegistrations: vi.fn(),
  issueHajjAccessToken: vi.fn(),
  stampHajjPackageRequest: vi.fn(),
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
  countNewHajjRegistrations: mocks.countNewHajjRegistrations,
  listNewHajjRegistrations: mocks.listNewHajjRegistrations,
  issueHajjAccessToken: mocks.issueHajjAccessToken,
  stampHajjPackageRequest: mocks.stampHajjPackageRequest,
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

function registration(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    status: 'new',
    registration_number: `HAJ-${id}`,
    contact_first_name: 'Aisha',
    contact_last_name: 'Jansen',
    contact_email: `${id}@example.com`,
    season: { slug: 'hadj-2027', label: 'Hadj 2027' },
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

const sendOne = () => single.POST(post(`${BASE}/${ID}/package-link`), CONTEXT);
const sendBulk = (after: string | null = null) =>
  bulk.POST(post(`${BASE}/package-links`, { season: 'hadj-2027', after }));

let logged: unknown[] = [];

beforeEach(() => {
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
        seasonLabel: 'Hadj 2027',
        packageUrl: `https://x.test/p?token=${TOKEN}`,
        reminder: false,
      },
    });
    expect(mocks.stampHajjPackageRequest).toHaveBeenCalledWith({
      registrationId: ID,
      organizationId: 'org-1',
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
    expect(mocks.stampHajjPackageRequest).not.toHaveBeenCalled();
    expect(JSON.stringify([body, logged])).not.toContain(TOKEN);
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

  it('counts the new registrations of the season, read as the organiser', async () => {
    mocks.countNewHajjRegistrations.mockResolvedValue(3);

    const response = await bulk.GET(
      new NextRequest(`${BASE}/package-links?season=hadj-2027`, {
        headers: { authorization: 'Bearer token' },
      }),
    );

    expect(await response.json()).toEqual({ count: 3 });
    expect(mocks.countNewHajjRegistrations).toHaveBeenCalledWith(mocks.createBearerUserClient(), {
      organizationId: 'org-1',
      seasonId: 'season-1',
    });
  });

  it('reports per registration and stamps only the mails that went out', async () => {
    mocks.listNewHajjRegistrations.mockResolvedValue(many(3));
    mocks.sendHajjPackageRequest
      .mockResolvedValueOnce({ success: true })
      .mockResolvedValueOnce({ success: false });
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
    expect(mocks.stampHajjPackageRequest.mock.calls).toEqual([
      [{ registrationId: 'r10', organizationId: 'org-1' }],
    ]);
  });

  it('sends a batch and says where the next one starts', async () => {
    mocks.listNewHajjRegistrations.mockResolvedValue(many(11));

    const response = await sendBulk('r05');
    const body = await response.json();

    expect(mocks.listNewHajjRegistrations).toHaveBeenCalledWith(mocks.createBearerUserClient(), {
      organizationId: 'org-1',
      seasonId: 'season-1',
      after: 'r05',
      limit: 11,
    });
    expect(body.results).toHaveLength(10);
    expect(body.next).toBe('r19');
    expect(mocks.sendHajjPackageRequest).toHaveBeenCalledTimes(10);
  });

  it('skips a registration without e-mail address', async () => {
    mocks.listNewHajjRegistrations.mockResolvedValue([registration('r1', { contact_email: '' })]);

    const body = await (await sendBulk()).json();

    expect(body.results[0].outcome).toBe('skipped');
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  it('sends nothing for a season that is not the organisation’s', async () => {
    mocks.fetchHajjSeasonRows.mockResolvedValue([]);

    expect((await sendBulk()).status).toBe(404);
    expect(mocks.listNewHajjRegistrations).not.toHaveBeenCalled();
  });
});
