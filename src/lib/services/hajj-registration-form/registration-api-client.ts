import type { HajjDraftRef } from './registration-form-state';
import type { NusukPhotoKind } from '@/lib/hajj-photo/nusuk-photo-rules';
import type { HajjRegistrationWarning } from '@/lib/services/hajj-registration/registration-warnings';

// Card #683: the browser side of the public Hajj API. Every failure becomes a Dutch sentence; the
// server already only sends generic ones.

const NETWORK_MESSAGE = 'Er is geen verbinding. Controleer uw internet en probeer het opnieuw.';
const GENERIC_MESSAGE = 'Er is iets misgegaan. Probeer het later opnieuw.';

export interface HajjApiFailure {
  ok: false;
  status: number;
  code: string | null;
  message: string;
  fields?: Record<string, string>;
}

export type HajjApiResult<T> = ({ ok: true } & T) | HajjApiFailure;

interface ErrorBody {
  code?: string;
  error?: string;
  fields?: Record<string, string>;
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
  return {
    ok: false,
    status: response.status,
    code: body?.code ?? null,
    message: body?.error || GENERIC_MESSAGE,
    fields: body?.fields,
  };
}

async function send<T>(url: string, init: RequestInit): Promise<HajjApiResult<T>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, credentials: 'same-origin', cache: 'no-store' });
  } catch {
    return { ok: false, status: 0, code: 'NETWORK', message: NETWORK_MESSAGE };
  }
  if (!response.ok) {
    return toFailure(response);
  }
  const body = await readJson<T>(response);
  return body
    ? { ok: true, ...body }
    : { ok: false, status: response.status, code: null, message: GENERIC_MESSAGE };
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

export function uploadHajjDocumentRequest(input: {
  apiBase: string;
  draft: HajjDraftRef;
  personKey: number;
  kind: NusukPhotoKind;
  file: File;
}): Promise<HajjApiResult<{ path: string }>> {
  const body = new FormData();
  body.append('kind', input.kind);
  body.append('person_key', String(input.personKey));
  body.append('file', input.file, input.file.name);
  return send(`${input.apiBase}/drafts/${encodeURIComponent(input.draft.id)}/upload`, {
    method: 'POST',
    headers: { 'x-draft-token': input.draft.token },
    body,
  });
}

export function submitHajjRegistrationRequest(
  apiBase: string,
  payload: unknown,
): Promise<HajjApiResult<{ registration_number: string; warnings: HajjRegistrationWarning[] }>> {
  return send(`${apiBase}/registrations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
