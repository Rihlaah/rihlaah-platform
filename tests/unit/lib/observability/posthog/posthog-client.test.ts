import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const posthogMock = vi.hoisted(() => ({
  init: vi.fn(),
  identify: vi.fn(),
  reset: vi.fn(),
  startSessionRecording: vi.fn(),
  stopSessionRecording: vi.fn(),
  get_session_replay_url: vi.fn(),
  _isIdentified: vi.fn(),
  get_explicit_consent_status: vi.fn(() => 'pending'),
  opt_in_capturing: vi.fn(),
  opt_out_capturing: vi.fn(),
}));

vi.mock('posthog-js', () => ({ default: posthogMock }));

const STAGING_APP = { hostname: 'staging.app.rihlaah.com', isWebdriver: false };

async function loadClient() {
  return import('@/lib/observability/posthog/posthog-client');
}

describe('initPosthog', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('starts PostHog on the staging app host with the environment property', async () => {
    const client = await loadClient();

    expect(client.initPosthog(STAGING_APP)).toBe(true);
    expect(client.isPosthogActive()).toBe(true);
    expect(posthogMock.init).toHaveBeenCalledWith(
      'phc_test',
      expect.objectContaining({ api_host: '/ingest' }),
    );

    const register = vi.fn();
    posthogMock.init.mock.calls[0][1].loaded({
      register,
      get_explicit_consent_status: () => 'pending',
    });
    expect(register).toHaveBeenCalledWith({ environment: 'staging', surface: 'app' });
  });

  it('loads nothing without the key', async () => {
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', '');
    const client = await loadClient();

    expect(client.initPosthog(STAGING_APP)).toBe(false);
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(client.isPosthogActive()).toBe(false);
  });

  it('loads nothing under webdriver', async () => {
    const client = await loadClient();

    expect(client.initPosthog({ ...STAGING_APP, isWebdriver: true })).toBe(false);
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it('loads nothing on the personal Hajj package page', async () => {
    const client = await loadClient();

    expect(
      client.initPosthog({
        hostname: 'book.rihlaah.com',
        isWebdriver: false,
        pathname: '/hadj/acme/hadj-2027/pakket',
      }),
    ).toBe(false);
    expect(posthogMock.init).not.toHaveBeenCalled();
    expect(client.isPosthogActive()).toBe(false);
  });

  it('records a booking host visitor anonymously from the first page view', async () => {
    const client = await loadClient();

    expect(
      client.initPosthog({ hostname: 'book.rihlaah.com', isWebdriver: false, pathname: '/x' }),
    ).toBe(true);
    const options = posthogMock.init.mock.calls[0][1];
    expect(options.disable_session_recording).toBe(false);
    const register = vi.fn();
    options.loaded({ register, get_explicit_consent_status: () => 'pending' });
    expect(register).toHaveBeenCalledWith({ environment: 'prod', surface: 'booking' });
    expect(posthogMock.identify).not.toHaveBeenCalled();
  });

  it('marks Hajj pages and their organization on a shared booking host', async () => {
    const client = await loadClient();

    client.initPosthog({
      hostname: 'staging.book.rihlaah.com',
      isWebdriver: false,
      pathname: '/hadj/celebrityhajj/2027',
    });
    const register = vi.fn();
    posthogMock.init.mock.calls[0][1].loaded({
      register,
      get_explicit_consent_status: () => 'pending',
    });
    expect(register).toHaveBeenCalledWith({
      environment: 'staging',
      surface: 'hajj',
      organization_slug: 'celebrityhajj',
    });
  });

  it('keeps the app host waiting for a sign-in', async () => {
    const client = await loadClient();

    client.initPosthog(STAGING_APP);
    expect(posthogMock.init.mock.calls[0][1].disable_session_recording).toBe(true);
  });

  it('loads nothing on develop or locally', async () => {
    const client = await loadClient();

    expect(client.initPosthog({ hostname: 'localhost', isWebdriver: false })).toBe(false);
    expect(posthogMock.init).not.toHaveBeenCalled();
  });

  it('passes a visitor choice on to PostHog on public pages only', async () => {
    const client = await loadClient();
    client.applyVisitorConsent('accepted');
    expect(posthogMock.opt_in_capturing).not.toHaveBeenCalled();

    client.initPosthog({ hostname: 'book.rihlaah.com', isWebdriver: false, pathname: '/x' });
    client.applyVisitorConsent('accepted');

    expect(posthogMock.opt_in_capturing).toHaveBeenCalledTimes(1);
  });

  it('never changes consent on the signed-in app', async () => {
    const client = await loadClient();
    client.initPosthog(STAGING_APP);

    client.applyVisitorConsent('rejected');

    expect(posthogMock.opt_out_capturing).not.toHaveBeenCalled();
  });

  it('gives the replay URL only while active', async () => {
    const client = await loadClient();
    posthogMock.get_session_replay_url.mockReturnValue('https://eu.posthog.com/replay/1');

    expect(client.currentPosthogReplayUrl()).toBeNull();
    client.initPosthog(STAGING_APP);
    expect(client.currentPosthogReplayUrl()).toBe('https://eu.posthog.com/replay/1');
  });
});

describe('identity helpers', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  async function startedIdentity() {
    const client = await loadClient();
    client.initPosthog(STAGING_APP);
    return import('@/lib/observability/posthog/posthog-identity');
  }

  it('identifies by the auth UUID with the allowed properties only', async () => {
    vi.stubEnv('NEXT_PUBLIC_APP_VERSION', '1.4.0');
    const identity = await startedIdentity();

    identity.identifyPosthogUser({
      auth_user_id: 'auth-uuid',
      role: ['organizer'],
      organization_id: 'org-1',
      email: 'pelgrim@example.com',
      first_name: 'Aisha',
      passport_number: 'X123',
    } as Parameters<typeof identity.identifyPosthogUser>[0]);

    expect(posthogMock.identify).toHaveBeenCalledWith('auth-uuid', {
      role: ['organizer'],
      organization_id: 'org-1',
      app_version: '1.4.0',
      platform: 'web',
    });
    expect(posthogMock.startSessionRecording).toHaveBeenCalled();
  });

  it('stops the replay and resets on sign-out', async () => {
    const identity = await startedIdentity();

    identity.resetPosthogUser();

    expect(posthogMock.stopSessionRecording).toHaveBeenCalled();
    expect(posthogMock.reset).toHaveBeenCalled();
  });

  it('does nothing while PostHog is off', async () => {
    const identity = await import('@/lib/observability/posthog/posthog-identity');

    identity.identifyPosthogUser({ auth_user_id: 'auth-uuid', role: 'organizer' });
    identity.resetPosthogUser();

    expect(posthogMock.identify).not.toHaveBeenCalled();
    expect(posthogMock.reset).not.toHaveBeenCalled();
    expect(identity.isPosthogUserIdentified()).toBe(false);
  });

  it('turns a single role into a list and a missing organization into null', async () => {
    const identity = await import('@/lib/observability/posthog/posthog-identity');

    expect(identity.posthogIdentityProperties({ auth_user_id: 'a', role: 'guide' })).toMatchObject({
      role: ['guide'],
      organization_id: null,
      platform: 'web',
    });
  });
});

describe('identity on a public host', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv('NEXT_PUBLIC_POSTHOG_KEY', 'phc_test');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('never identifies or resets a booking host visitor', async () => {
    const client = await loadClient();
    client.initPosthog({ hostname: 'book.rihlaah.com', isWebdriver: false, pathname: '/x' });
    const identity = await import('@/lib/observability/posthog/posthog-identity');

    identity.identifyPosthogUser({ auth_user_id: 'u', role: ['guide'] });
    identity.resetPosthogUser();

    expect(posthogMock.identify).not.toHaveBeenCalled();
    expect(posthogMock.startSessionRecording).not.toHaveBeenCalled();
    expect(posthogMock.reset).not.toHaveBeenCalled();
  });
});
