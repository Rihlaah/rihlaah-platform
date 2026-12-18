// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeDb, type FakeDb, fakeSupabaseClient } from './fake-site-db';
import { ORG_ID, segment, SITE_ID, siteRequest, siteTables } from './site-fixtures';

// Card #757: POST /messages emails a form of the client site to the key's organization.

const SECRET_VALUE = 'geheime-waarde-van-de-bezoeker';
const HTTP_ACCEPTED = 202;
const SITE_MESSAGE_LIMIT = 5;

const mocks = vi.hoisted(() => ({
  db: null as FakeDb | null,
  consumeSharedRateLimit: vi.fn(),
  sendSiteMessage: vi.fn(),
}));

vi.mock('@/lib/supabase/admin', () => ({
  getSupabaseAdmin: () => fakeSupabaseClient(mocks.db!),
}));
vi.mock('@/lib/helpers/shared-rate-limit', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  consumeSharedRateLimit: mocks.consumeSharedRateLimit,
}));
vi.mock('@/lib/services/sites/site-message', () => ({
  sendSiteMessage: mocks.sendSiteMessage,
}));

const { POST } = await import('@/app/api/sites/v1/messages/route');

function messageBody(overrides: Record<string, unknown> = {}) {
  return {
    form: 'contact',
    form_title: 'Contactformulier',
    fields: [{ label: 'Bericht', value: SECRET_VALUE }],
    ...overrides,
  };
}

function send(body: unknown) {
  return POST(siteRequest('/messages', { method: 'POST', body }), segment({}));
}

beforeEach(() => {
  mocks.db = createFakeDb({ ...siteTables() });
  mocks.consumeSharedRateLimit
    .mockReset()
    .mockResolvedValue({ allowed: true, retryAfterSeconds: 0 });
  mocks.sendSiteMessage.mockReset().mockResolvedValue('sent');
});

describe('POST /api/sites/v1/messages', () => {
  it('sends the message for the organization of the key and answers 202 sent', async () => {
    const response = await send(messageBody());

    expect(response.status).toBe(HTTP_ACCEPTED);
    expect(await response.json()).toEqual({ status: 'sent' });
    expect(mocks.sendSiteMessage).toHaveBeenCalledWith({
      organizationId: ORG_ID,
      request: messageBody(),
    });
    expect(mocks.consumeSharedRateLimit).toHaveBeenCalledWith(
      expect.objectContaining({
        bucket: `sites:${SITE_ID}:messages`,
        limit: SITE_MESSAGE_LIMIT,
      }),
    );
  });

  it('answers 401 without a valid key and sends nothing', async () => {
    const response = await POST(
      siteRequest('/messages', { method: 'POST', key: null, body: messageBody() }),
      segment({}),
    );

    expect(response.status).toBe(401);
    expect(mocks.sendSiteMessage).not.toHaveBeenCalled();
  });

  it.each([
    ['an unknown form', { form: 'newsletter' }],
    ['no fields', { fields: [] }],
    ['an organization id', { organization_id: ORG_ID }],
    ['an http logo', { style: { name: 'X', logo_url: 'http://a.nl/logo.png' } }],
  ])('refuses %s as VALIDATION_FAILED', async (_label, overrides) => {
    const response = await send(messageBody(overrides));

    expect(response.status).toBe(400);
    expect((await response.json()).code).toBe('VALIDATION_FAILED');
    expect(mocks.sendSiteMessage).not.toHaveBeenCalled();
  });

  it('answers 429 when the visitor sent too many messages', async () => {
    mocks.consumeSharedRateLimit.mockResolvedValue({ allowed: false, retryAfterSeconds: 60 });

    const response = await send(messageBody());

    expect(response.status).toBe(429);
    expect(mocks.sendSiteMessage).not.toHaveBeenCalled();
  });

  it('answers 422 MESSAGES_NOT_CONFIGURED when the organization has no address', async () => {
    mocks.sendSiteMessage.mockResolvedValue('not_configured');

    const response = await send(messageBody());

    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('MESSAGES_NOT_CONFIGURED');
  });

  it('answers 503 PROVIDER_UNAVAILABLE when the mail provider refuses, without the message', async () => {
    mocks.sendSiteMessage.mockResolvedValue('delivery_failed');

    const response = await send(messageBody());

    expect(response.status).toBe(503);
    const text = await response.text();
    expect(text).toContain('PROVIDER_UNAVAILABLE');
    expect(text).not.toContain(SECRET_VALUE);
  });

  it('logs no field value when the service throws', async () => {
    mocks.sendSiteMessage.mockRejectedValue(new Error('boom'));
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await send(messageBody());

    expect(response.status).toBe(500);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(SECRET_VALUE);
  });
});
