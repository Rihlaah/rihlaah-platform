import type { HajjDraftRef } from './registration-form-state';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';

// Card #683: the browser side of the public Hajj API. Every failure becomes a sentence for the
// visitor; the server already only sends generic ones, in the language of the request. A failure
// that never reached the server (no connection, an unreadable answer) has no sentence of its own:
// `fallback` names the one the page shows in its own language (card #703).

// A mobile browser can drop the first request of a page (iOS Safari); one more try after a pause.
const UPLOAD_RETRY_DELAY_MS = 1000;

export type HajjFailureFallback = 'network' | 'generic';

export interface HajjApiFailure {
  ok: false;
  status: number;
  code: string | null;
  message: string;
  fields?: Record<string, string>;
  fallback?: HajjFailureFallback;
  // 'invalid_file': the picture itself was refused (upload route).
  reason?: string;
}

export type HajjApiResult<T> = ({ ok: true } & T) | HajjApiFailure;

interface ErrorBody {
  code?: string;
  error?: string;
  fields?: Record<string, string>;
  reason?: string;
}

/**
 * An upload that failed for anything but the picture itself. The visitor cannot fix that, so the
 * form may be sent without the photo.
 */
export function isTechnicalUploadFailure(failure: { reason?: string }): boolean {
  return failure.reason !== 'invalid_file';
}

export function hajjApiBasePath(orgSlug: string, seasonSlug: string): string {
  return `/api/public/hajj/${encodeURIComponent(orgSlug)}/${encodeURIComponent(seasonSlug)}`;
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function toFailure(response: Response): Promise<HajjApiFailure> {
  const body = await readJson<ErrorBody>(response);
  const message = body?.error ?? '';
  return {
    ok: false,
    status: response.status,
    code: body?.code ?? null,
    message,
    fields: body?.fields,
    reason: body?.reason,
    fallback: message ? undefined : 'generic',
  };
}

async function send<T>(url: string, init: RequestInit): Promise<HajjApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    return { ok: false, status: 0, code: 'NETWORK', message: '', fallback: 'network' };
  }
  if (!response.ok) {
    return toFailure(response);
  }
  const body = await readJson<T>(response);
  return body
    ? { ok: true, ...body }
    : { ok: false, status: response.status, code: null, message: '', fallback: 'generic' };
}

export async function createHajjDraftRequest(
  apiBase: string,
): Promise<HajjApiResult<{ draft: HajjDraftRef }>> {
  const result = await send<{ draft_id: string; draft_token: string }>(`${apiBase}/drafts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    draft: { id: result.draft_id, token: result.draft_token, createdAt: Date.now() },
  };
}

interface UploadHajjDocumentInput {
  apiBase: string;
  draft: HajjDraftRef;
  personKey: number;
  kind: NusukPhotoKind;
  file: File;
}

function sendUploadAttempt(
  input: UploadHajjDocumentInput,
): Promise<HajjApiResult<{ path: string }>> {
  const body = new FormData();
  body.append('kind', input.kind);
  body.append('person_key', String(input.personKey));
  body.append('file', input.file, input.file.name);
  // Also as a field: a proxy in front of a client site can drop the header.
  body.append('draft_token', input.draft.token);
  return send(`${input.apiBase}/drafts/${encodeURIComponent(input.draft.id)}/upload`, {
    method: 'POST',
    headers: { 'x-draft-token': input.draft.token },
    body,
  });
}

function isNetworkFailure(result: HajjApiResult<unknown>): boolean {
  return !result.ok && result.code === 'NETWORK';
}

export async function uploadHajjDocumentRequest(
  input: UploadHajjDocumentInput,
): Promise<HajjApiResult<{ path: string }>> {
  const firstAttempt = await sendUploadAttempt(input);
  if (!isNetworkFailure(firstAttempt)) {
    return firstAttempt;
  }
  await new Promise((resolve) => setTimeout(resolve, UPLOAD_RETRY_DELAY_MS));
  return sendUploadAttempt(input);
}

export function submitHajjRegistrationRequest(
  apiBase: string,
  payload: unknown,
): Promise<HajjApiResult<{ registration_number: string }>> {
  return send(`${apiBase}/registrations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

/** Card #763: the two forms with only an e-mail address (the link for another device, the prices). */
export function sendHajjMailRequest(
  url: string,
  body: Record<string, string>,
): Promise<HajjApiResult<{ ok: true }>> {
  return send(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
