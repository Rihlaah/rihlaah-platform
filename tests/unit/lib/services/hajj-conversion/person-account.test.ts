import { beforeEach, describe, expect, it, vi } from 'vitest';

// Card #772: the account of one converted traveller, the same steps as adding a pilgrim to a trip:
// a login for an e-mail address, or the main applicant's. Card #826: access and start mail are not
// decided here (see app-access.test.ts). Never throws.

const mocks = vi.hoisted(() => ({
  fetchConversionPilgrim: vi.fn(),
  linkPilgrimLogin: vi.fn(),
  provisionAccount: vi.fn(),
  ensurePublicUser: vi.fn(),
}));

vi.mock('server-only', () => ({}));
vi.mock('@/lib/repositories/hajj-conversion-store-repository', () => ({
  fetchConversionPilgrim: mocks.fetchConversionPilgrim,
  linkPilgrimLogin: mocks.linkPilgrimLogin,
}));
vi.mock('@/lib/auth/provision-account', () => ({ provisionAccount: mocks.provisionAccount }));
vi.mock('@/lib/services/pilgrim/pilgrim-account-service', () => ({
  ensurePublicUser: mocks.ensurePublicUser,
}));

const { makeHajjAccount, readHajjLogin } =
  await import('@/lib/services/hajj-conversion/person-account');

const CONTEXT = {
  organizationId: 'org-1',
  actorAuthUserId: 'organizer-auth',
  mainAuthUserId: null as string | null,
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
  mocks.provisionAccount.mockResolvedValue({ authUserId: 'auth-new', appId: 'demotravel' });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('a new pilgrim with an e-mail address', () => {
  it('gets a login and a users row, linked to the pilgrim', async () => {
    await expect(makeHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('own');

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
      login: { authUserId: 'auth-new', appId: 'demotravel' },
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
  });
});

describe('a pilgrim with a login already', () => {
  beforeEach(() => {
    mocks.fetchConversionPilgrim.mockResolvedValue({ ...PILGRIM, auth_user_id: 'auth-old' });
  });

  it('keeps it', async () => {
    await expect(makeHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('own');

    expect(mocks.provisionAccount).not.toHaveBeenCalled();
    expect(mocks.linkPilgrimLogin).not.toHaveBeenCalled();
  });
});

// The booking flow's dependant rule: without an address of their own a traveller signs in as the
// main applicant, with no users row and no mail of their own.
describe('a traveller without an e-mail address', () => {
  const WITH_MAIN = { ...CONTEXT, mainAuthUserId: 'auth-main' };
  const travellerWith = (authUserId: string | null) =>
    mocks.fetchConversionPilgrim.mockResolvedValue({
      ...PILGRIM,
      email: null,
      auth_user_id: authUserId,
    });

  beforeEach(() => {
    travellerWith(null);
  });

  function nothingOfTheirOwn() {
    expect(mocks.provisionAccount).not.toHaveBeenCalled();
    expect(mocks.ensurePublicUser).not.toHaveBeenCalled();
  }

  it('is linked to the login of the main applicant', async () => {
    await expect(makeHajjAccount('pilgrim-2', WITH_MAIN)).resolves.toBe('linked');

    expect(mocks.linkPilgrimLogin).toHaveBeenCalledWith({
      pilgrimId: 'pilgrim-2',
      organizationId: 'org-1',
      authUserId: 'auth-main',
    });
    nothingOfTheirOwn();
  });

  it('stays linked at a second conversion', async () => {
    travellerWith('auth-main');

    await expect(makeHajjAccount('pilgrim-2', WITH_MAIN)).resolves.toBe('linked');
    expect(mocks.linkPilgrimLogin).not.toHaveBeenCalled();
    nothingOfTheirOwn();
  });

  it('keeps a login of their own', async () => {
    travellerWith('auth-old');

    await expect(makeHajjAccount('pilgrim-2', WITH_MAIN)).resolves.toBe('ready');
    expect(mocks.linkPilgrimLogin).not.toHaveBeenCalled();
    nothingOfTheirOwn();
  });

  it('has no account while the main applicant has none to link to', async () => {
    await expect(makeHajjAccount('pilgrim-2', CONTEXT)).resolves.toBe('no_email');
    expect(mocks.linkPilgrimLogin).not.toHaveBeenCalled();
    nothingOfTheirOwn();
  });

  it('answers "failed" when linking fails', async () => {
    mocks.linkPilgrimLogin.mockRejectedValue(new Error('down'));

    await expect(makeHajjAccount('pilgrim-2', WITH_MAIN)).resolves.toBe('failed');
  });
});

describe('the login of the main applicant', () => {
  it('is read from the pilgrim', async () => {
    mocks.fetchConversionPilgrim.mockResolvedValue({ ...PILGRIM, auth_user_id: 'auth-main' });

    await expect(readHajjLogin('pilgrim-1', 'org-1')).resolves.toBe('auth-main');
  });

  it('is unknown, without failing the conversion, when the read fails', async () => {
    mocks.fetchConversionPilgrim.mockRejectedValue(new Error('down'));

    await expect(readHajjLogin('pilgrim-1', 'org-1')).resolves.toBeNull();
  });
});

describe('failures', () => {
  it.each([
    ['the pilgrim is gone', () => mocks.fetchConversionPilgrim.mockResolvedValue(null)],
    ['the login cannot be made', () => mocks.provisionAccount.mockRejectedValue(new Error('x'))],
  ])('answers "failed" when %s', async (_label, arrange) => {
    arrange();

    await expect(makeHajjAccount('pilgrim-1', CONTEXT)).resolves.toBe('failed');
  });
});
