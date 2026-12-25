import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #772: the account of one converted traveller, the same steps as adding a pilgrim to a trip:
// a login for an e-mail address, the status of the trip's access window, and an invitation only
// inside that window (else the cron sends it later). Never throws.

const mocks = vi.hoisted(() => ({
  fetchConversionPilgrim: vi.fn(),
  linkPilgrimLogin: vi.fn(),
  provisionAccount: vi.fn(),
  ensurePublicUser: vi.fn(),
  findPilgrimUserRecord: vi.fn(),
  updatePilgrimStatus: vi.fn(),
  checkUserIsActive: vi.fn(),
  issueActivationLink: vi.fn(),
  sendBrandedActivationEmail: vi.fn(),
  getOrganizationBranding: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/repositories/hajj-conversion-store-repository', () => ({
  fetchConversionPilgrim: mocks.fetchConversionPilgrim,
  linkPilgrimLogin: mocks.linkPilgrimLogin,
}));
vi.mock('@/lib/auth/provision-account', () => ({ provisionAccount: mocks.provisionAccount }));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  ensurePublicUser: mocks.ensurePublicUser,
  findPilgrimUserRecord: mocks.findPilgrimUserRecord,
  updatePilgrimStatus: mocks.updatePilgrimStatus,
  checkUserIsActive: mocks.checkUserIsActive,
  buildPilgrimActivationEmailPayload: (input: object) => input,
}));
vi.mock('@/lib/services/auth/account-activation-service', () => ({
  issueActivationLink: mocks.issueActivationLink,
}));
vi.mock('@/lib/email/account-activation', () => ({
  sendBrandedActivationEmail: mocks.sendBrandedActivationEmail,
}));
vi.mock('@/lib/services/branding/branding-service', () => ({
  getOrganizationBranding: mocks.getOrganizationBranding,
}));

const { activateHajjAccount } = await import('@/lib/services/hajj-conversion/person-account');

const CONTEXT = {
  organizationId: 'org-1',
  actorAuthUserId: 'organizer-auth',
  trip: { id: 'trip-1', name: 'Hadj 2027', start_date: '2027-05-10', end_date: '2027-06-01' },
};
const PILGRIM = {
  email: 'ahmed@example.test',
  first_name: 'Ahmed',
  last_name: 'Ali',
  auth_user_id: null as string | null,
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.fetchConversionPilgrim.mockResolvedValue({ ...PILGRIM });
  mocks.provisionAccount.mockResolvedValue({ authUserId: 'auth-new' });
  mocks.findPilgrimUserRecord.mockResolvedValue({ id: 'user-1', status: 'active' });
  mocks.checkUserIsActive.mockResolvedValue(true);
  mocks.issueActivationLink.mockResolvedValue({ kind: 'issued', link: 'https://app.test/a' });
  mocks.sendBrandedActivationEmail.mockResolvedValue({ success: true });
  mocks.getOrganizationBranding.mockResolvedValue({ branding: { companyName: 'Al Noor' } });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a new pilgrim with an e-mail address', () => {
  it('gets a login, a users row and an invitation', async () => {
    await expect(activateHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('invited');

    expect(mocks.fetchConversionPilgrim).toHaveBeenCalledWith({
      pilgrimId: 'pilgrim-1',
      organizationId: 'org-1',
    });
    expect(mocks.provisionAccount).toHaveBeenCalledWith({
      email: 'ahmed@example.test',
      organizationId: 'org-1',
      role: 'pilgrim',
      actorAuthUserId: 'organizer-auth',
    });
    expect(mocks.ensurePublicUser).toHaveBeenCalledWith({
      authUserId: 'auth-new',
      email: 'ahmed@example.test',
      organizationId: 'org-1',
      firstName: 'Ahmed',
      lastName: 'Ali',
    });
    expect(mocks.linkPilgrimLogin).toHaveBeenCalledWith({
      pilgrimId: 'pilgrim-1',
      organizationId: 'org-1',
      authUserId: 'auth-new',
    });
    expect(mocks.sendBrandedActivationEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'ahmed@example.test',
        tripName: 'Hadj 2027',
        tripStartDate: '2027-05-10',
        tripEndDate: '2027-06-01',
        activationLink: 'https://app.test/a',
      }),
    );
  });

  it('is linked before the status of the access window is set', async () => {
    await activateHajjAccount('pilgrim-1', CONTEXT);

    expect(mocks.updatePilgrimStatus).toHaveBeenCalledWith('user-1', 'org-1');
    expect(mocks.linkPilgrimLogin.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.updatePilgrimStatus.mock.invocationCallOrder[0],
    );
  });

  it('waits for the access window with the invitation', async () => {
    mocks.checkUserIsActive.mockResolvedValue(false);

    await expect(activateHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('later');
    expect(mocks.issueActivationLink).not.toHaveBeenCalled();
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });
});

describe('a pilgrim with a login already', () => {
  beforeEach(() => {
    mocks.fetchConversionPilgrim.mockResolvedValue({ ...PILGRIM, auth_user_id: 'auth-old' });
  });

  it('keeps it', async () => {
    await expect(activateHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('invited');

    expect(mocks.provisionAccount).not.toHaveBeenCalled();
    expect(mocks.linkPilgrimLogin).not.toHaveBeenCalled();
    expect(mocks.updatePilgrimStatus).toHaveBeenCalledWith('user-1', 'org-1');
  });

  it('gets no invitation when the account is active already', async () => {
    mocks.issueActivationLink.mockResolvedValue({ kind: 'already_activated' });

    await expect(activateHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('ready');
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });
});

describe('a traveller without an e-mail address', () => {
  it('gets no login and never the address of someone else', async () => {
    mocks.fetchConversionPilgrim.mockResolvedValue({ ...PILGRIM, email: null });

    await expect(activateHajjAccount('pilgrim-2', CONTEXT)).resolves.toBe('no_email');
    expect(mocks.provisionAccount).not.toHaveBeenCalled();
    expect(mocks.ensurePublicUser).not.toHaveBeenCalled();
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });

  it('keeps the status of a login it shares up to date', async () => {
    mocks.fetchConversionPilgrim.mockResolvedValue({
      ...PILGRIM,
      email: null,
      auth_user_id: 'auth-main',
    });

    await expect(activateHajjAccount('pilgrim-2', CONTEXT)).resolves.toBe('no_email');
    expect(mocks.updatePilgrimStatus).toHaveBeenCalledWith('user-1', 'org-1');
    expect(mocks.sendBrandedActivationEmail).not.toHaveBeenCalled();
  });
});

describe('failures', () => {
  it.each([
    ['the pilgrim is gone', () => mocks.fetchConversionPilgrim.mockResolvedValue(null)],
    ['the login cannot be made', () => mocks.provisionAccount.mockRejectedValue(new Error('x'))],
    ['there is no users row', () => mocks.findPilgrimUserRecord.mockResolvedValue(null)],
    ['no link can be made', () => mocks.issueActivationLink.mockResolvedValue({ kind: 'error' })],
    [
      'the mail is not sent',
      () => mocks.sendBrandedActivationEmail.mockResolvedValue({ success: false }),
    ],
  ])('answers "failed" when %s', async (_label, arrange) => {
    arrange();

    await expect(activateHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('failed');
  });
});
