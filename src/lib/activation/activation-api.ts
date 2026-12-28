import { parseServerProblems } from '@/lib/auth-policy/password-messages';
import { withCaptchaToken } from '@/lib/captcha/captcha-request-body';
import { withFunctionRegion } from '@/lib/supabase/function-region';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

// Browser client for the three public activation edge functions (card #616
// contract, .frugal-fable/pilot-20261126/activation-contract.md). Called from
// the browser on purpose, like the /pay page: the functions rate-limit per
// client IP, and a Next.js proxy would put every visitor behind the one IP of
// the server. The raw token only travels in a POST body, never in a URL.

export type ActivationTokenStatus = 'valid' | 'expired' | 'used' | 'revoked' | 'invalid';

export type ActivationErrorCode =
  | 'invalid_request'
  | 'method_not_allowed'
  | 'rate_limited'
  | 'weak_password'
  | 'token_not_usable'
  | 'invalid_token'
  | 'token_still_valid'
  | 'already_activated'
  | 'user_not_found'
  | 'unauthorized'
  | 'forbidden'
  | 'send_failed'
  // Staff mode only (card #819): the app of the login has no account pages.
  | 'account_pages_missing'
  | 'captcha_required'
  | 'captcha_failed'
  | 'try_again'
  | 'internal_error'
  // Not from the server: the request never got an answer.
  | 'network_error';

export type ActivationApiResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      errorCode: ActivationErrorCode;
      tokenStatus?: ActivationTokenStatus;
      /** `weak_password` only: the rule's problems the server named (empty: none named). */
      problems?: PasswordProblem[];
    };

export interface TokenValidation {
  status: ActivationTokenStatus;
  displayName: string | null;
  /** true: pilgrim/guide only (no web access). null: older backend, unknown. */
  appOnly: boolean | null;
}

export interface OrganizerResendInput {
  userId: string;
  organizationId: string | null;
  accessToken: string;
}

const KNOWN_ERROR_CODES = new Set<string>([
  'invalid_request',
  'method_not_allowed',
  'rate_limited',
  'weak_password',
  'token_not_usable',
  'invalid_token',
  'token_still_valid',
  'already_activated',
  'user_not_found',
  'unauthorized',
  'forbidden',
  'send_failed',
  'account_pages_missing',
  'captcha_required',
  'captcha_failed',
  'try_again',
  'internal_error',
]);

const TOKEN_STATUSES = new Set<string>(['valid', 'expired', 'used', 'revoked', 'invalid']);

type JsonObject = Record<string, unknown>;

function functionUrl(name: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  return withFunctionRegion(`${supabaseUrl}/functions/v1/${name}`);
}

function requestHeaders(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

function toTokenStatus(value: unknown): ActivationTokenStatus | undefined {
  return typeof value === 'string' && TOKEN_STATUSES.has(value)
    ? (value as ActivationTokenStatus)
    : undefined;
}

function toErrorResult(body: JsonObject): ActivationApiResult<never> {
  const code = body.error_code;
  const errorCode =
    typeof code === 'string' && KNOWN_ERROR_CODES.has(code)
      ? (code as ActivationErrorCode)
      : 'internal_error';
  const result: ActivationApiResult<never> = {
    ok: false,
    errorCode,
    tokenStatus: toTokenStatus(body.status),
  };
  return errorCode === 'weak_password'
    ? { ...result, problems: parseServerProblems(body.problems) }
    : result;
}

interface FunctionCall<T> {
  name: string;
  payload: JsonObject;
  readData: (body: JsonObject) => T;
  accessToken?: string;
}

async function postFunction(
  call: FunctionCall<unknown>,
): Promise<{ ok: boolean; body: JsonObject } | null> {
  try {
    const response = await fetch(functionUrl(call.name), {
      method: 'POST',
      headers: requestHeaders(call.accessToken),
      body: JSON.stringify(call.payload),
    });
    const body = (await response.json().catch(() => ({}))) as JsonObject;
    return { ok: response.ok, body };
  } catch {
    return null;
  }
}

async function callFunction<T>(call: FunctionCall<T>): Promise<ActivationApiResult<T>> {
  const answer = await postFunction(call);
  if (!answer) {
    return { ok: false, errorCode: 'network_error' };
  }
  if (!answer.ok || answer.body.success === false) {
    return toErrorResult(answer.body);
  }
  return { ok: true, data: call.readData(answer.body) };
}

/** Read-only: what the token is, and whose. Never consumes it. */
export function validateActivationToken(
  token: string,
): Promise<ActivationApiResult<TokenValidation>> {
  return callFunction({
    name: 'validate-activation-token',
    payload: { token },
    readData: (body) => ({
      status: toTokenStatus(body.status) ?? 'invalid',
      displayName: typeof body.display_name === 'string' ? body.display_name : null,
      appOnly: typeof body.app_only === 'boolean' ? body.app_only : null,
    }),
  });
}

/** Sets the password and uses up the token. Only ever called on form submit. */
export function activateAccount(
  token: string,
  password: string,
): Promise<ActivationApiResult<{ email: string | null }>> {
  return callFunction({
    name: 'activate-account',
    payload: { token, password },
    readData: (body) => ({ email: typeof body.email === 'string' ? body.email : null }),
  });
}

function readExpiresAt(body: JsonObject): { expiresAt: string | null } {
  return { expiresAt: typeof body.expires_at === 'string' ? body.expires_at : null };
}

/** Expired-link screen: mails a new link, proven by the expired or revoked token. */
export function resendActivationByToken(
  token: string,
  captchaToken?: string | null,
): Promise<ActivationApiResult<{ expiresAt: string | null }>> {
  return callFunction({
    name: 'resend-activation',
    payload: withCaptchaToken({ token }, captchaToken),
    readData: readExpiresAt,
  });
}

/** Organizer dashboard: mails a new link to a user of the organizer's organization. */
export function resendActivationByOrganizer(
  input: OrganizerResendInput,
): Promise<ActivationApiResult<{ expiresAt: string | null }>> {
  const payload: JsonObject = { user_id: input.userId };
  if (input.organizationId) {
    payload.organization_id = input.organizationId;
  }
  return callFunction({
    name: 'resend-activation',
    payload,
    readData: readExpiresAt,
    accessToken: input.accessToken,
  });
}
