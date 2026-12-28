import { beforeEach, describe, expect, it, vi } from 'vitest';

import { notifyHajjRegistration } from '@/lib/services/hajj-registration/registration-notifications';

import type { HajjRegistrationNotice } from '@/lib/services/hajj-registration/registration-notifications';

const mocks = vi.hoisted(() => ({
  sendConfirmation: vi.fn(),
  raiseOrgAlert: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/email/hajj-registration', () => ({
  sendHajjRegistrationConfirmation: mocks.sendConfirmation,
}));
vi.mock('@/lib/services/alerts/raise-org-alert', () => ({ raiseOrgAlert: mocks.raiseOrgAlert }));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: vi.fn().mockResolvedValue({ branding: {} }),
}));
vi.mock('@/lib/supabase/admin', () => ({ getSupabaseAdmin: vi.fn(() => ({})) }));

const DASHBOARD_PATH = '/dashboard/organisator/hadj/registraties/reg-1';

function noticeWith(links: Partial<HajjRegistrationNotice['links']>): HajjRegistrationNotice {
  return {
    organization: { id: 'org-1', email: 'info@org.nl' },
    season: {
      label: 'Hadj 2027',
      hijri_year: 1448,
      expected_start_date: null,
      expected_end_date: null,
    },
    registrationId: 'reg-1',
    registrationNumber: 'HAJ-2027-0001',
    registration: {
      first_name: 'Ahmed',
      last_name: 'Jansen',
      email: 'ahmed@example.nl',
      phone: '+31612345678',
      companion_count: 1,
    },
    links: {
      seasonUrl: 'https://book.rihlaah.com/hadj/org/hadj-mei-2027',
      dashboardPath: null,
      ...links,
    },
  } as unknown as HajjRegistrationNotice;
}

describe('notifyHajjRegistration recipients and dashboard link', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendConfirmation.mockResolvedValue({ success: true });
    mocks.raiseOrgAlert.mockResolvedValue(undefined);
  });

  it('mails only the person who registered and raises the alert for the organisation', async () => {
    await notifyHajjRegistration(noticeWith({}));

    expect(mocks.sendConfirmation).toHaveBeenCalledTimes(1);
    expect(mocks.sendConfirmation.mock.calls[0][0].to).toBe('ahmed@example.nl');
    expect(mocks.raiseOrgAlert).toHaveBeenCalledTimes(1);
    expect(mocks.sendConfirmation.mock.calls.some(([mail]) => mail.to === 'info@org.nl')).toBe(
      false,
    );
  });

  it('tells the mail which photo failed to upload, leaving out a hidden one', async () => {
    const notice = noticeWith({});
    notice.season.photo_requirement = 'required';
    notice.season.passport_copy_requirement = 'hidden';
    notice.registration.photos_failed = ['photo_path', 'passport_path'];

    await notifyHajjRegistration(notice);

    expect(mocks.sendConfirmation.mock.calls[0][0].props.missingPhotos).toEqual(['photo_path']);
  });

  it('raises the alert without a link when the dashboard is not available', async () => {
    await notifyHajjRegistration(noticeWith({}));

    expect(mocks.raiseOrgAlert.mock.calls[0][1].actionLink).toBeNull();
  });

  it('passes the dashboard link to the alert when it is available', async () => {
    await notifyHajjRegistration(
      noticeWith({
        dashboardPath: DASHBOARD_PATH,
      }),
    );

    expect(mocks.raiseOrgAlert.mock.calls[0][1].actionLink).toBe(DASHBOARD_PATH);
  });
});

describe('notifyHajjRegistration season label', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.sendConfirmation.mockResolvedValue({ success: true });
    mocks.raiseOrgAlert.mockResolvedValue(undefined);
  });

  it('shows the season with its month in the confirmation mail and the alert', async () => {
    const notice = noticeWith({});
    notice.season.expected_start_date = '2027-05-14';

    await notifyHajjRegistration(notice);

    expect(mocks.sendConfirmation.mock.calls[0][0].props.seasonLabel).toBe('Hadj mei 2027');
    expect(mocks.raiseOrgAlert.mock.calls[0][1].message).toContain('Hadj mei 2027');
  });

  it('sends no season dates to the main booker: every package has its own dates', async () => {
    await notifyHajjRegistration(noticeWith({}));

    expect(mocks.sendConfirmation.mock.calls[0][0].props).not.toHaveProperty('datesLabel');
  });
});
