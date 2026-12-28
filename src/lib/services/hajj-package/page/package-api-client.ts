import { HAJJ_ORGANIZATION_HEADER, HAJJ_PACKAGE_API } from '../package-request';

import type { HajjPackageView } from '../package-types';
import type { HajjPackageUploadKind } from '@/lib/validations/hajj-package-requests.schema';

// Card #768: the calls of the package page. The token goes in the body of a POST and nowhere else.

export interface PackageFailure {
  ok: false;
  /** 0 when there was no answer at all. */
  status: number;
  code: string;
  /** The server's own sentence, blank when there was none. */
  message: string;
  fields?: Record<string, string>;
}

export type PackageReply<Data> = { ok: true; data: Data } | PackageFailure;

const UNREADABLE = { code: 'NETWORK', message: '' };

async function failureOf(response: Response): Promise<PackageFailure> {
  const body = (await response.json().catch(() => null)) as {
    code?: string;
    error?: string;
    fields?: Record<string, string>;
  } | null;
  return {
    ok: false,
    status: response.status,
    code: body?.code ?? UNREADABLE.code,
    message: body?.error ?? UNREADABLE.message,
    fields: body?.fields,
  };
}

async function post<Data>(
  name: string,
  orgSlug: string,
  init: { body: string | FormData; headers?: Record<string, string> },
): Promise<PackageReply<Data>> {
  try {
    const response = await fetch(`${HAJJ_PACKAGE_API}/${name}`, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      body: init.body,
      headers: { ...init.headers, [HAJJ_ORGANIZATION_HEADER]: orgSlug },
    });
    if (!response.ok) {
      return await failureOf(response);
    }
    return { ok: true, data: (await response.json()) as Data };
  } catch {
    return { ok: false, status: 0, ...UNREADABLE };
  }
}

function postJson<Data>(name: string, orgSlug: string, body: object) {
  return post<Data>(name, orgSlug, {
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });
}

export function openPackage(orgSlug: string, token: string) {
  return postJson<HajjPackageView>('open', orgSlug, { token });
}

export function reportNoPackageBought(orgSlug: string, token: string) {
  return postJson<HajjPackageView>('no-package', orgSlug, { token });
}

/** Card #830: step 1, answered with yes. */
export function reportPackageBought(
  orgSlug: string,
  report: { token: string; package_id: string; person_count: number },
) {
  return postJson<HajjPackageView>('report', orgSlug, report);
}

export function savePackage(orgSlug: string, body: object) {
  return postJson<HajjPackageView>('save', orgSlug, body);
}

export function uploadPackageFile(
  orgSlug: string,
  upload: { token: string; personKey: string; kind: HajjPackageUploadKind; file: File },
) {
  const form = new FormData();
  form.set('token', upload.token);
  form.set('person_key', upload.personKey);
  form.set('kind', upload.kind);
  form.set('file', upload.file);
  return post<{ path: string }>('upload', orgSlug, { body: form });
}
