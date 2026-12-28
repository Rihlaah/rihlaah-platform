import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #769: the daily reminder of an unanswered package request. The database decides who is due
// and hands each reminder out once, so the route claims once and sends one mail per claim.

const mocks = vi.hoisted(() => ({
  claimHajjPackageReminders: vi.fn(),
  fetchHajjReminderRecipient: vi.fn(),
  issueHajjAccessToken: vi.fn(),
  stampHajjRequest: vi.fn(),
  hajjPackageLink: vi.fn(),
  sendHajjPackageRequest: vi.fn(),
  getOrganizationBranding: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/repositories/hajj-dashboard-package-repository', () => ({
  claimHajjPackageReminders: mocks.claimHajjPackageReminders,
  fetchHajjReminderRecipient: mocks.fetchHajjReminderRecipient,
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
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { GET } = await import('@/app/api/cron/hajj-package-reminders/route');

const TOKEN = 'secret-token-value';
const FAILED_EVENT = 'cron.hajj-package-reminders.failed';

/** The answer, without waiting out the pause before a second try. */
async function run(): Promise<Response> {
  const pending = GET(request());
  await vi.runAllTimersAsync();
  return pending;
}

function request(authorization: string | null = 'Bearer cron-secret'): NextRequest {
  return new NextRequest('https://platform.test/api/cron/hajj-package-reminders', {
    headers: authorization ? { authorization } : {},
  });
}

const claim = (id: string, step = 'package_check') => ({
  step,
  registration_id: id,
  organization_id: `org-of-${id}`,
  season_id: 's',
  reminder_number: 1,
});

function recipient(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    status: 'new',
    package_reported_at: null,
    details_submitted_at: null,
    package_check_requested_at: '2026-12-10T10:00:00Z',
    package_reminder_count: 1,
    details_requested_at: null,
    details_reminder_count: 0,
    registration_number: `HAJ-${id}`,
    contact_first_name: 'Aisha',
    contact_last_name: 'Jansen',
    contact_email: `${id}@example.com`,
    season: { slug: 'hadj-2027', label: 'Hadj 2027', expected_start_date: '2027-05-10' },
    ...overrides,
  };
}

let logged: unknown[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  vi.stubEnv('CRON_SECRET', 'cron-secret');
  logged = [];
  for (const level of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, level).mockImplementation((...args) => void logged.push(...args.map(String)));
  }
  mocks.claimHajjPackageReminders.mockResolvedValue([claim('a'), claim('b')]);
  mocks.fetchHajjReminderRecipient.mockImplementation(async ({ registrationId }) =>
    recipient(registrationId),
  );
  mocks.issueHajjAccessToken.mockResolvedValue({ ok: true, data: TOKEN });
  mocks.hajjPackageLink.mockResolvedValue(`https://x.test/p?token=${TOKEN}`);
  mocks.getOrganizationBranding.mockResolvedValue({ branding: { companyName: 'Al Noor' } });
  mocks.sendHajjPackageRequest.mockResolvedValue({ success: true });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('GET /api/cron/hajj-package-reminders', () => {
  it.each([null, 'Bearer wrong', 'cron-secret'])('refuses the header %s', async (header) => {
    const response = await GET(request(header));

    expect(response.status).toBe(401);
    expect(mocks.claimHajjPackageReminders).not.toHaveBeenCalled();
  });

  it('claims nothing without a configured secret', async () => {
    vi.stubEnv('CRON_SECRET', '');

    expect((await GET(request())).status).toBe(500);
    expect(mocks.claimHajjPackageReminders).not.toHaveBeenCalled();
  });

  it('claims once and mails each claim a reminder with its own link', async () => {
    const response = await GET(request());
    const body = await response.json();

    expect(body).toEqual({ success: true, claimed: 2, sent: 2, failed: 0, skipped: 0 });
    expect(mocks.claimHajjPackageReminders).toHaveBeenCalledTimes(1);
    expect(mocks.fetchHajjReminderRecipient).toHaveBeenCalledWith({
      registrationId: 'a',
      organizationId: 'org-of-a',
    });
    expect(mocks.issueHajjAccessToken.mock.calls).toEqual([['a'], ['b']]);
    expect(mocks.sendHajjPackageRequest.mock.calls.map(([mail]) => mail.to)).toEqual([
      'a@example.com',
      'b@example.com',
    ]);
    expect(mocks.sendHajjPackageRequest.mock.calls[0][0].props).toMatchObject({
      reminder: true,
      seasonLabel: 'Hadj mei 2027',
    });
    // The claim counted the reminder; the stamp of the request stays as it was.
    expect(mocks.stampHajjRequest).not.toHaveBeenCalled();
    expect(JSON.stringify([body, logged, mocks.sendAlert.mock.calls])).not.toContain(TOKEN);
  });

  it.each([
    ['answered meanwhile', { package_reported_at: '2026-12-20T10:00:00Z' }],
    ['no longer new', { status: 'package_bought' }],
  ])('issues no link for a registration that is %s', async (_label, change) => {
    mocks.claimHajjPackageReminders.mockResolvedValue([claim('a')]);
    mocks.fetchHajjReminderRecipient.mockResolvedValue(recipient('a', change));

    const body = await (await GET(request())).json();

    expect(body).toMatchObject({ claimed: 1, sent: 0, skipped: 1 });
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  // Card #830: step 2, only after the organiser asked for the details.
  it('reminds of the details with the mail of that step', async () => {
    mocks.claimHajjPackageReminders.mockResolvedValue([claim('a', 'details')]);
    mocks.fetchHajjReminderRecipient.mockResolvedValue(
      recipient('a', { status: 'package_bought', package_reported_at: '2026-12-11T10:00:00Z' }),
    );

    expect(await (await GET(request())).json()).toMatchObject({ sent: 1 });
    expect(mocks.sendHajjPackageRequest.mock.calls[0][0].props).toMatchObject({
      step: 'details',
      reminder: true,
    });
  });

  it.each([
    ['handed in meanwhile', { details_submitted_at: '2026-12-20T10:00:00Z' }],
    ['changed to no package', { status: 'no_package' }],
  ])('sends no details reminder for a registration that is %s', async (_label, change) => {
    mocks.claimHajjPackageReminders.mockResolvedValue([claim('a', 'details')]);
    mocks.fetchHajjReminderRecipient.mockResolvedValue(
      recipient('a', { status: 'package_bought', ...change }),
    );

    expect(await (await GET(request())).json()).toMatchObject({ sent: 0, skipped: 1 });
    expect(mocks.issueHajjAccessToken).not.toHaveBeenCalled();
  });

  it('carries on after a failure and reports it', async () => {
    mocks.fetchHajjReminderRecipient.mockRejectedValueOnce(new Error('down'));

    const body = await (await GET(request())).json();

    expect(body).toMatchObject({ claimed: 2, sent: 1, failed: 1 });
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ eventKey: 'cron.hajj-package-reminders.failed' }),
    );
  });

  // Card #769: somebody resends these by hand, so the alert names them. Numbers only.
  it('names the failed registration numbers, one alert per organisation', async () => {
    mocks.claimHajjPackageReminders.mockResolvedValue(
      ['a', 'b', 'c', 'd'].map((id) => ({
        ...claim(id),
        organization_id: id === 'c' ? 'org-2' : 'org-1',
      })),
    );
    mocks.sendHajjPackageRequest.mockImplementation(async ({ to }) => ({
      success: to === 'd@example.com',
    }));

    const body = await (await run()).json();

    expect(body).toEqual({ success: true, claimed: 4, sent: 1, failed: 3, skipped: 0 });
    const alerts = mocks.sendAlert.mock.calls.map(([alert]) => alert);
    expect(alerts).toEqual([
      expect.objectContaining({
        eventKey: FAILED_EVENT,
        organizationId: 'org-1',
        message: expect.stringMatching(/^2 reminder\(s\) .*: HAJ-a, HAJ-b$/),
      }),
      expect.objectContaining({
        eventKey: FAILED_EVENT,
        organizationId: 'org-2',
        message: expect.stringMatching(/^1 reminder\(s\) .*: HAJ-c$/),
      }),
    ]);
    expect(JSON.stringify(alerts)).not.toMatch(/example\.com|Aisha|Jansen|secret-token|https:/);
  });

  it('says so when the number of a failed reminder could not be read', async () => {
    mocks.claimHajjPackageReminders.mockResolvedValue([claim('a')]);
    mocks.fetchHajjReminderRecipient.mockRejectedValue(new Error('down'));

    await run();

    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        organizationId: 'org-of-a',
        message: expect.stringContaining('1 without a number'),
      }),
    );
  });

  it('answers 500 without a reason when the claim fails', async () => {
    mocks.claimHajjPackageReminders.mockRejectedValue(new Error('relation missing'));

    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('relation');
  });
});
