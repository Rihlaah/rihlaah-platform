import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { HajjRegistrationActionError } from '@/lib/services/hajj-registration-actions/action-error';
import {
  OrganizerAuthError,
  OrganizerForbiddenError,
  OrganizerNotFoundError,
} from '@/lib/services/organizer/organizer-service-errors';

// Card #683: POST /api/organizer/hajj/registrations/[id]/documents. Every answer is uncached and
// holds a short Dutch sentence at most: never a storage path, a draft id or an object id.

const mocks = vi.hoisted(() => ({
  addHajjRegistrationDocument: vi.fn(),
  sendAlert: vi.fn(),
}));

vi.mock('@/lib/services/hajj-document-add/add-document-service', () => ({
  addHajjRegistrationDocument: mocks.addHajjRegistrationDocument,
}));
vi.mock('@/lib/monitoring/alert', () => ({ sendAlert: mocks.sendAlert }));

const { POST } = await import('@/app/api/organizer/hajj/registrations/[id]/documents/route');

const REGISTRATION_ID = '7d0f3c1e-1b2a-4c3d-8e9f-0a1b2c3d4e5f';
const context = { params: Promise.resolve({ id: REGISTRATION_ID }) };
const PATH_LIKE = /drafts\/|_path|draft_id|object/;

function request(): NextRequest {
  const body = new FormData();
  body.append('kind', 'photo');
  body.append('file', new File(['x'], 'x.png', { type: 'image/png' }));
  return new NextRequest(
    `https://platform.test/api/organizer/hajj/registrations/${REGISTRATION_ID}/documents`,
    {
      method: 'POST',
      headers: { authorization: 'Bearer token', 'x-organization-id': 'org-1' },
      body,
    },
  );
}

async function respond() {
  const response = await POST(request(), context);
  const text = await response.text();
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  expect(text).not.toMatch(PATH_LIKE);
  return { status: response.status, body: JSON.parse(text) as Record<string, unknown>, response };
}

beforeEach(() => {
  vi.resetAllMocks();
});

describe('POST /api/organizer/hajj/registrations/[id]/documents', () => {
  it('answers 201 with nothing but ok', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({ kind: 'added' });

    const { status, body } = await respond();

    expect(status).toBe(201);
    expect(body).toEqual({ ok: true });
  });

  it('hands the caller, the id and a lazy form reader to the service', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({ kind: 'added' });

    await POST(request(), context);

    const call = mocks.addHajjRegistrationDocument.mock.calls[0][0];
    expect(call).toMatchObject({
      authHeader: 'Bearer token',
      organizationId: 'org-1',
      registrationId: REGISTRATION_ID,
    });
    const formData = (await call.readForm()) as FormData;
    expect(formData.get('kind')).toBe('photo');
  });

  it.each([
    [new OrganizerAuthError('x'), 401],
    [new OrganizerForbiddenError('x'), 403],
    [new OrganizerNotFoundError('x'), 404],
  ])('maps %s to %i', async (error, expected) => {
    mocks.addHajjRegistrationDocument.mockRejectedValue(error);

    expect((await respond()).status).toBe(expected);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });

  it('answers 429 with Retry-After', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({
      kind: 'rate_limited',
      retryAfterSeconds: 120,
    });

    const { status, response } = await respond();

    expect(status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('120');
  });

  it('answers an invalid request with 422', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({ kind: 'invalid_request' });

    const { status, body } = await respond();

    expect(status).toBe(422);
    expect(body.error).toMatch(/\S/);
  });

  it.each([
    ['REGISTRATION_CONVERTED', 'al ingedeeld'],
    ['HAJJ_MODULE_DISABLED', 'staat uit'],
  ] as const)('answers %s with 409 and its own message', async (code, text) => {
    mocks.addHajjRegistrationDocument.mockRejectedValue(new HajjRegistrationActionError(code));

    const { status, body } = await respond();

    expect(status).toBe(409);
    expect(body.code).toBe(code);
    expect(body.error).toContain(text);
    expect(mocks.sendAlert).not.toHaveBeenCalled();
  });

  it('answers 422 with the Dutch message of the file check', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({
      kind: 'invalid_file',
      message: 'De pasfoto moet een PNG-bestand zijn.',
    });

    const { status, body } = await respond();

    expect(status).toBe(422);
    expect(body.error).toBe('De pasfoto moet een PNG-bestand zijn.');
  });

  it('answers 500 and alerts without details when storing failed', async () => {
    mocks.addHajjRegistrationDocument.mockResolvedValue({ kind: 'storage_failed' });

    const { status } = await respond();

    expect(status).toBe(500);
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ context: { reason: 'storage_failed' } }),
    );
  });

  it('hides the message of an unexpected failure, keeps paths out of the log and alerts', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.addHajjRegistrationDocument.mockRejectedValue(
      new Error('update drafts/hajj/abc/0/passport_1.jpg failed'),
    );

    const { status, body } = await respond();

    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain('passport_1');
    expect(errors).toHaveBeenCalled();
    expect(JSON.stringify(errors.mock.calls)).not.toContain('drafts/');
    expect(mocks.sendAlert).toHaveBeenCalledWith(
      expect.objectContaining({ context: { reason: 'exception' } }),
    );
  });
});
