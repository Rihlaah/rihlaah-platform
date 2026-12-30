import { HajjDashboardHttpError } from '@/lib/repositories/hajj-dashboard-http-error';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

import type { HajjDocumentKind } from '@/lib/repositories/secure-document-repository';

// Card #683: browser side of the organiser Hajj dashboard. It calls the organiser API with the
// session token and the current organisation, the way the other organiser pages do.

const HTTP_UNAUTHORIZED = 401;

async function buildHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new HajjDashboardHttpError(HTTP_UNAUTHORIZED);
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${session.access_token}` };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  return headers;
}

export async function fetchHajjDashboard<T>(path: string): Promise<T> {
  const response = await fetch(path, { headers: await buildHeaders(), cache: 'no-store' });
  if (!response.ok) {
    throw new HajjDashboardHttpError(response.status);
  }
  return (await response.json()) as T;
}

const HTTP_UNPROCESSABLE = 422;
const FALLBACK_FILENAME = 'hadj-aanmeldingen.csv';
const FILENAME_PATTERN = /filename="([^"]+)"/;

export interface HajjDownloadedFile {
  blob: Blob;
  filename: string;
}

async function refusalOf(response: Response): Promise<Error> {
  if (response.status !== HTTP_UNPROCESSABLE) {
    return new HajjDashboardHttpError(response.status);
  }
  const body = (await response.json().catch(() => null)) as { error?: string } | null;
  return new Error(body?.error ?? `Hajj dashboard request failed with status ${response.status}`);
}

/** Fetches a file the organiser API answers as an attachment (the CSV export). */
export async function downloadHajjFile(path: string): Promise<HajjDownloadedFile> {
  const response = await fetch(path, { headers: await buildHeaders(), cache: 'no-store' });
  if (!response.ok) {
    throw await refusalOf(response);
  }
  const disposition = response.headers.get('Content-Disposition') ?? '';
  return {
    blob: await response.blob(),
    filename: FILENAME_PATTERN.exec(disposition)?.[1] ?? FALLBACK_FILENAME,
  };
}

export type HajjDocumentUploadResult =
  { ok: true } | { ok: false; status: number; message: string | null };

async function readRefusalMessage(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === 'string' ? body.error : null;
  } catch {
    return null;
  }
}

export interface HajjDocumentTarget {
  kind: HajjDocumentKind;
  personId?: string;
}

/** "Document toevoegen": sends one prepared file; a refusal comes back with its Dutch message.
 * Without a person it belongs to the main applicant (the Nusuk confirmation has no person). */
export async function uploadHajjRegistrationDocument(
  registrationId: string,
  { kind, personId }: HajjDocumentTarget,
  file: File,
): Promise<HajjDocumentUploadResult> {
  const body = new FormData();
  body.append('kind', kind);
  if (personId) {
    body.append('person_id', personId);
  }
  body.append('file', file, file.name);
  const response = await fetch(
    `/api/organizer/hajj/registrations/${encodeURIComponent(registrationId)}/documents`,
    { method: 'POST', headers: await buildHeaders(), body, cache: 'no-store' },
  );
  if (response.ok) {
    return { ok: true };
  }
  return { ok: false, status: response.status, message: await readRefusalMessage(response) };
}

export type HajjWriteResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      status: number;
      code: string | null;
      /** The server's sentence, in the organiser's language. */
      message: string | null;
      fields: string[];
    };

async function refusalBody(response: Response) {
  const body = (await response.json().catch(() => null)) as {
    code?: string;
    error?: string;
    fields?: string[];
  } | null;
  return {
    status: response.status,
    code: body?.code ?? null,
    message: body?.error ?? null,
    fields: body?.fields ?? [],
  };
}

/** A write of the organiser API (card #770). A refusal is a result, not an error. */
export async function sendHajjRequest<T>(
  path: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: unknown,
): Promise<HajjWriteResult<T>> {
  const response = await fetch(path, {
    method,
    headers: { ...(await buildHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
    cache: 'no-store',
  });
  if (!response.ok) {
    return { ok: false, ...(await refusalBody(response)) };
  }
  return { ok: true, data: (await response.json()) as T };
}
