import { parseServerProblems } from '@/lib/auth-policy/password-messages';
import { supabase } from '@/lib/supabase/client';
import { withFunctionRegion } from '@/lib/supabase/function-region';

import {
  dutchAuthText,
  flowErrorKey,
  type LinkTokenStatus,
  toLinkTokenStatus,
} from './auth-flow-messages';

import type { PasswordProblem } from '@/lib/auth-policy/password-policy';

// Card #587: one way to call the password and e-mail functions. Called from
// the browser on purpose (like /activeren): the functions limit per client IP,
// and a Next.js route would put every visitor behind the one IP of the server.
// The raw token and every password only travel in a POST body.

type JsonObject = Record<string, unknown>;

export interface FlowFailure {
  ok: false;
  errorCode: string;
  /** Dutch text for the code; never text from the backend. Screens translate `messageKey`. */
  message: string;
  /** Catalog key (namespace `auth`) of the text for the code in the active language. */
  messageKey?: string;
  /** `token_not_usable` only, when the backend named why. */
  status?: LinkTokenStatus;
  /** `weak_password` only: the problems the rule named (empty: none named). */
  problems?: PasswordProblem[];
}

export type FlowResult<T = undefined> = { ok: true; data: T } | FlowFailure;

export interface FlowCall {
  name: string;
  body: JsonObject;
  /** Own session for the functions that need a JWT. */
  accessToken?: string;
  /** Per call overrides of the text of a code: the catalog key (namespace `auth`) to use. */
  messages?: Readonly<Record<string, string>>;
}

function functionUrl(name: string): string {
  return withFunctionRegion(`${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/functions/v1/${name}`);
}

function headersFor(accessToken?: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
}

export function failure(
  errorCode: string,
  messages?: FlowCall['messages'],
  extra: Partial<FlowFailure> = {},
): FlowFailure {
  const messageKey = flowErrorKey(errorCode, messages);
  return { ok: false, errorCode, message: dutchAuthText(messageKey), messageKey, ...extra };
}

function failureFromBody(body: JsonObject, messages?: FlowCall['messages']): FlowFailure {
  const code = typeof body.error_code === 'string' ? body.error_code : 'internal_error';
  const extra: Partial<FlowFailure> = {};
  if (code === 'token_not_usable' && body.status !== undefined) {
    extra.status = toLinkTokenStatus(body.status);
  }
  if (code === 'weak_password') {
    extra.problems = parseServerProblems(body.problems);
  }
  return failure(code, messages, extra);
}

async function post(call: FlowCall): Promise<{ ok: boolean; body: JsonObject } | null> {
  try {
    const response = await fetch(functionUrl(call.name), {
      method: 'POST',
      headers: headersFor(call.accessToken),
      body: JSON.stringify(call.body),
    });
    const body = (await response.json().catch(() => ({}))) as JsonObject;
    return { ok: response.ok, body };
  } catch {
    return null;
  }
}

/** Posts to a function and returns the answer body, or a Dutch failure. */
export async function callAuthFunction(call: FlowCall): Promise<FlowResult<JsonObject>> {
  const answer = await post(call);
  if (!answer) {
    return failure('network_error', call.messages);
  }
  if (!answer.ok || answer.body.success !== true) {
    return failureFromBody(answer.body, call.messages);
  }
  return { ok: true, data: answer.body };
}

/** Same call with the signed-in user's access token (no session: `unauthorized`). */
export async function callAuthFunctionWithSession(
  call: Omit<FlowCall, 'accessToken'>,
): Promise<FlowResult<JsonObject>> {
  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;
  if (!accessToken) {
    return failure('unauthorized', call.messages);
  }
  return callAuthFunction({ ...call, accessToken });
}

function withoutData(answer: FlowResult<JsonObject>): FlowResult {
  return answer.ok ? { ok: true, data: undefined } : answer;
}

/** A call whose success carries no data. */
export async function callAuthAction(call: FlowCall): Promise<FlowResult> {
  return withoutData(await callAuthFunction(call));
}

/** The same, with the signed-in user's session. */
export async function callAuthActionWithSession(
  call: Omit<FlowCall, 'accessToken'>,
): Promise<FlowResult> {
  return withoutData(await callAuthFunctionWithSession(call));
}
