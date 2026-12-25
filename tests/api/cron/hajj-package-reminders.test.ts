import { NextRequest } from 'next/server';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Card #769: the daily reminder of an unanswered package request. The database decides who is due
// and hands each reminder out once, so the route claims once and sends one mail per claim.

const mocks = vi.hoisted(() => ({
  claimHajjPackageReminders: vi.fn(),
  fetchHajjReminderRecipient: vi.fn(),
  issueHajjAccessToken: vi.fn(),
  stampHajjPackageRequest: vi.fn(),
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
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { GET } = await import('@/app/api/cron/hajj-package-reminders/route');

const TOKEN = 'secret-token-value';

function request(authorization: string | null = 'Bearer cron-secret'): NextRequest {
  return new NextRequest('https://platform.test/api/cron/hajj-package-reminders', {
    headers: authorization ? { authorization } : {},
  });
}

const claim = (id: string) => ({
  registration_id: id,
  organization_id: `org-of-${id}`,
  season_id: 's',
  reminder_number: 1,
});

function recipient(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    status: 'new',
    submitted_at: null,
    registration_number: `HAJ-${id}`,
    contact_first_name: 'Aisha',
    contact_last_name: 'Jansen',
    contact_email: `${id}@example.com`,
    season: { slug: 'hadj-2027', label: 'Hadj 2027' },
    ...overrides,
  };
}

let logged: unknown[] = [];

beforeEach(() => {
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

afterEach(() => vi.unstubAllEnvs());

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
    expect(mocks.sendHajjPackageRequest.mock.calls[0][0].props.reminder).toBe(true);
    // The claim counted the reminder; the stamp of the request stays as it was.
    expect(mocks.stampHajjPackageRequest).not.toHaveBeenCalled();
    expect(JSON.stringify([body, logged, mocks.sendAlert.mock.calls])).not.toContain(TOKEN);
  });

  it.each([
    ['submitted meanwhile', { submitted_at: '2026-12-20T10:00:00Z' }],
    ['no longer new', { status: 'package_bought' }],
  ])('issues no link for a registration that is %s', async (_label, change) => {
    mocks.claimHajjPackageReminders.mockResolvedValue([claim('a')]);
    mocks.fetchHajjReminderRecipient.mockResolvedValue(recipient('a', change));

    const body = await (await GET(request())).json();

    expect(body).toMatchObject({ claimed: 1, sent: 0, skipped: 1 });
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

  it('answers 500 without a reason when the claim fails', async () => {
    mocks.claimHajjPackageReminders.mockRejectedValue(new Error('relation missing'));

    const response = await GET(request());

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain('relation');
  });
});
