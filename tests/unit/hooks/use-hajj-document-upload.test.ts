// @vitest-environment jsdom
import { useState } from 'react';

import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createEmptyForm,
  type HajjRegistrationForm,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import { useHajjDocumentUpload } from '@/hooks/useHajjDocumentUpload';

// The pasfoto and the passport copy uploaded at the same moment (staging, 2026-12-08) each created
// their own draft; the server then refused the registration because the photos sat in two draft
// folders. Every upload of one form must end up in the one draft the form sends.

const api = vi.hoisted(() => ({
  createHajjDraftRequest: vi.fn(),
  uploadHajjDocumentRequest: vi.fn(),
}));

vi.mock('@/lib/services/hajj-registration-form/registration-api-client', async (original) => ({
  ...(await original<object>()),
  ...api,
}));

const track = vi.hoisted(() => vi.fn());
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({ trackHajjEvent: track }));

const API_BASE = '/api/public/hajj/org/season';
const PASFOTO = new File(['p'], 'pasfoto.png', { type: 'image/png' });
const PASSPORT = new File(['q'], 'passport.jpg', { type: 'image/jpeg' });

function draftOf(id: string) {
  return { id, token: `token-${id}`, createdAt: Date.now() };
}

function pathOf(input: { draft: { id: string }; kind: string }) {
  return `drafts/hajj/${input.draft.id}/0/${input.kind}_1.png`;
}

function renderUpload(initial: HajjRegistrationForm = createEmptyForm()) {
  return renderHook(() => {
    const [form, setForm] = useState(initial);
    const uploads = useHajjDocumentUpload({ apiBase: API_BASE, form, update: setForm });
    return { form, uploads };
  });
}

async function uploadBothAtOnce(result: ReturnType<typeof renderUpload>['result']) {
  await act(async () => {
    await Promise.all([
      result.current.uploads.upload({ kind: 'pasfoto', file: PASFOTO }),
      result.current.uploads.upload({ kind: 'passport', file: PASSPORT }),
    ]);
  });
}

describe('useHajjDocumentUpload', () => {
  let draftCount = 0;

  beforeEach(() => {
    vi.clearAllMocks();
    draftCount = 0;
    api.createHajjDraftRequest.mockImplementation(async () => {
      draftCount += 1;
      return { ok: true, draft: draftOf(`draft-${draftCount}`) };
    });
    api.uploadHajjDocumentRequest.mockImplementation(async (input) => ({
      ok: true,
      path: pathOf(input),
    }));
  });

  it('creates one draft for two uploads that start together', async () => {
    const { result } = renderUpload();
    await uploadBothAtOnce(result);

    expect(api.createHajjDraftRequest).toHaveBeenCalledTimes(1);
    expect(result.current.form.draft?.id).toBe('draft-1');
    expect(result.current.form.photo_path).toBe('drafts/hajj/draft-1/0/pasfoto_1.png');
    expect(result.current.form.passport_path).toBe('drafts/hajj/draft-1/0/passport_1.png');
  });

  it('renews an expired draft once when both uploads hear it expired', async () => {
    const expired = { ...createEmptyForm(), draft: draftOf('old') };
    api.uploadHajjDocumentRequest.mockImplementation(async (input) =>
      input.draft.id === 'old'
        ? { ok: false, status: 422, code: 'DRAFT_EXPIRED', message: 'verlopen' }
        : { ok: true, path: pathOf(input) },
    );
    const { result } = renderUpload(expired);
    await uploadBothAtOnce(result);

    expect(api.createHajjDraftRequest).toHaveBeenCalledTimes(1);
    expect(result.current.form.photo_path).toContain('draft-1/');
    expect(result.current.form.passport_path).toContain('draft-1/');
  });

  it('reuses the draft for an upload after the first one', async () => {
    const { result } = renderUpload();
    await act(async () => {
      await result.current.uploads.upload({ kind: 'pasfoto', file: PASFOTO });
    });
    await act(async () => {
      await result.current.uploads.upload({ kind: 'passport', file: PASSPORT });
    });

    expect(api.createHajjDraftRequest).toHaveBeenCalledTimes(1);
    expect(result.current.form.passport_path).toContain('draft-1/');
  });

  const addPasfoto = (result: ReturnType<typeof renderUpload>['result']) =>
    act(async () => {
      await result.current.uploads.upload({ kind: 'pasfoto', file: PASFOTO });
    });

  function failWith(failure: Record<string, unknown>) {
    api.uploadHajjDocumentRequest.mockResolvedValue({ ok: false, message: 'mislukt', ...failure });
  }

  it.each([
    ['no connection', { status: 0, code: 'NETWORK' }],
    ['a server error', { status: 500, code: 'INTERNAL' }],
    ['a rate limit', { status: 429, code: 'RATE_LIMITED' }],
    ['a request the server cannot read', { status: 422, code: 'INVALID' }],
    ['a draft that stays expired', { status: 422, code: 'DRAFT_EXPIRED' }],
  ])('lets the form go out without the photo after %s', async (_label, failure) => {
    failWith(failure);
    const { result } = renderUpload();
    await addPasfoto(result);

    expect(result.current.form.photos_failed).toEqual(['photo_path']);
    expect(result.current.uploads.failedFiles.pasfoto).toBe(PASFOTO);
    expect(track).toHaveBeenCalledWith('submit_error', { target: 'upload_pasfoto' });
  });

  it('does not open the way out when the picture itself is refused', async () => {
    failWith({ status: 422, code: 'INVALID', reason: 'invalid_file' });
    const { result } = renderUpload();
    await addPasfoto(result);

    expect(result.current.form.photos_failed).toEqual([]);
    expect(result.current.uploads.failedFiles.pasfoto).toBeUndefined();
  });

  it('notes only the slot that failed, and a successful retry clears it', async () => {
    failWith({ status: 500, code: 'INTERNAL' });
    const { result } = renderUpload();
    await addPasfoto(result);
    api.uploadHajjDocumentRequest.mockImplementation(async (input) => ({
      ok: true,
      path: pathOf(input),
    }));
    await act(async () => {
      await result.current.uploads.upload({ kind: 'passport', file: PASSPORT });
    });
    expect(result.current.form.photos_failed).toEqual(['photo_path']);

    await addPasfoto(result);
    expect(result.current.form.photos_failed).toEqual([]);
    expect(result.current.uploads.failedFiles).toEqual({});
  });

  it('notes the photo when no draft can be made', async () => {
    api.createHajjDraftRequest.mockResolvedValue({
      ok: false,
      status: 500,
      code: 'INTERNAL',
      message: 'mislukt',
    });
    const { result } = renderUpload();
    await addPasfoto(result);

    expect(result.current.form.photos_failed).toEqual(['photo_path']);
  });
});
