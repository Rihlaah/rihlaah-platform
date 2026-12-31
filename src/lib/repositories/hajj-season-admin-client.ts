import {
  HajjSeasonApiError,
  type HajjSeasonFieldErrors,
} from '@/lib/repositories/hajj-season-api-error';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';

// Card #683: browser side of the season API. It sends the session token and the current
// organisation, like the other organiser pages; a failed call carries the status, the Dutch
// message and the messages per field, so the form can show them next to the inputs.

const HTTP_UNAUTHORIZED = 401;
const HTTP_NO_CONTENT = 204;

async function buildHeaders(): Promise<Record<string, string>> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new HajjSeasonApiError(HTTP_UNAUTHORIZED);
  }
  const headers: Record<string, string> = { Authorization: `Bearer ${session.access_token}` };
  const organizationId = getCurrentOrganizationId();
  if (organizationId) {
    headers['X-Organization-Id'] = organizationId;
  }
  return headers;
}

async function failureOf(response: Response): Promise<HajjSeasonApiError> {
  const body = (await response.json().catch(() => null)) as {
    error?: string;
    fields?: HajjSeasonFieldErrors;
  } | null;
  return new HajjSeasonApiError(response.status, body?.error, body?.fields);
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
}

export async function requestHajjSeasons<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = await buildHeaders();
  const hasBody = options.body !== undefined;
  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers: hasBody ? { ...headers, 'Content-Type': 'application/json' } : headers,
    body: hasBody ? JSON.stringify(options.body) : undefined,
    cache: 'no-store',
  });
  if (!response.ok) {
    throw await failureOf(response);
  }
  if (response.status === HTTP_NO_CONTENT) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/** Uploads the photo of a guide; the answer is the public https address to keep in the season. */
export async function uploadHajjGuidePhoto(file: File): Promise<string> {
  const headers = await buildHeaders();
  const body = new FormData();
  body.set('file', file);
  const response = await fetch('/api/organizer/hajj/guide-photo', {
    method: 'POST',
    headers,
    body,
  });
  if (!response.ok) {
    throw await failureOf(response);
  }
  return ((await response.json()) as { url: string }).url;
}
