import { chaosFetch } from '@/lib/chaos/chaos-fetch';

import { MollieAuthError, MollieTransientError, MollieValidationError } from '../types';

// Thin fetch wrapper around the Mollie REST API. Errors are mapped onto the
// seam's error classes; the bearer token is never logged nor copied into an
// error message.

export const MOLLIE_API_BASE_URL = 'https://api.mollie.com';

const DEFAULT_TIMEOUT_MS = 10_000;
const HTTP_UNAUTHORIZED = 401;
const HTTP_UNPROCESSABLE = 422;
const HTTP_TOO_MANY_REQUESTS = 429;
const HTTP_SERVER_ERROR = 500;

export interface MollieFetchOptions {
  token: string;
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  testmode?: boolean;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

interface MollieErrorBody {
  status?: number;
  title?: string;
  detail?: string;
  field?: string;
}

export async function fetchWithTimeout(
  fetchImpl: typeof fetch,
  url: string,
  init: RequestInit & { timeoutMs?: number },
): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, ...requestInit } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { ...requestInit, signal: controller.signal });
  } catch {
    const reason = controller.signal.aborted ? 'timed out' : 'failed';
    throw new MollieTransientError(`Mollie request ${reason}`);
  } finally {
    clearTimeout(timer);
  }
}

export async function mollieFetch<T>(path: string, options: MollieFetchOptions): Promise<T> {
  const fetchImpl = options.fetchImpl ?? chaosFetch('mollie');
  const response = await fetchWithTimeout(fetchImpl, buildMollieUrl(path, options), {
    method: options.method ?? 'GET',
    headers: buildHeaders(options),
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    timeoutMs: options.timeoutMs,
  });
  if (!response.ok) {
    throw await toMollieError(response);
  }
  return (await response.json()) as T;
}

function buildMollieUrl(path: string, options: MollieFetchOptions): string {
  const url = `${MOLLIE_API_BASE_URL}${path}`;
  const isRead = (options.method ?? 'GET') === 'GET';
  return isRead && options.testmode ? withTestmodeParam(url) : url;
}

// Merges into any query string the path already carries.
function withTestmodeParam(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set('testmode', 'true');
  return parsed.toString();
}

function buildHeaders(options: MollieFetchOptions): Record<string, string> {
  const headers: Record<string, string> = { Authorization: `Bearer ${options.token}` };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

async function readErrorBody(response: Response): Promise<MollieErrorBody> {
  try {
    return (await response.json()) as MollieErrorBody;
  } catch {
    return {};
  }
}

async function toMollieError(response: Response): Promise<Error> {
  const status = response.status;
  if (status === HTTP_UNAUTHORIZED) {
    return new MollieAuthError('Mollie rejected the access token (401)');
  }
  if (status === HTTP_TOO_MANY_REQUESTS || status >= HTTP_SERVER_ERROR) {
    return new MollieTransientError(`Mollie is unavailable (${status})`);
  }
  const body = await readErrorBody(response);
  const detail = body.detail ?? body.title ?? `HTTP ${status}`;
  return new MollieValidationError(status === HTTP_UNPROCESSABLE ? body.field : undefined, detail);
}
