import 'server-only';

import { withFunctionRegion } from '@/lib/supabase/function-region';

// Card #819: the account edge functions, called for a visitor of a client website. The server key
// proves the call, x-app-id names the site's app and x-rihlaah-client-ip the visitor, so every
// limit and the captcha are the visitor's own. Never x-app-platform (it switches the captcha off).
// Nothing of a request or an answer is logged: they hold tokens, passwords and addresses.

const FUNCTION_TIMEOUT_MS = 15_000;

export interface FunctionAnswer {
  /** 0: the function could not be reached. */
  status: number;
  body: Record<string, unknown>;
}

export interface AccountFunctionCall {
  name: string;
  appId: string;
  visitorIp: string;
  payload: Record<string, unknown>;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name} environment variable`);
  }
  return value;
}

function requestOf({ appId, visitorIp, payload }: AccountFunctionCall): RequestInit {
  return {
    method: 'POST',
    headers: {
      apikey: requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
      'Content-Type': 'application/json',
      'x-rihlaah-server-key': requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
      'x-app-id': appId,
      'x-rihlaah-client-ip': visitorIp,
    },
    body: JSON.stringify(payload),
    cache: 'no-store',
    // The server key must never follow a redirect.
    redirect: 'error',
    signal: AbortSignal.timeout(FUNCTION_TIMEOUT_MS),
  };
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

export async function callAccountFunction(call: AccountFunctionCall): Promise<FunctionAnswer> {
  const url = withFunctionRegion(
    `${requireEnv('NEXT_PUBLIC_SUPABASE_URL')}/functions/v1/${call.name}`,
  );
  const request = requestOf(call);
  try {
    const response = await fetch(url, request);
    return { status: response.status, body: await readBody(response) };
  } catch (error) {
    console.error('[sites/account] function unreachable', {
      functionName: call.name,
      reason: error instanceof Error ? error.name : 'unknown',
    });
    return { status: 0, body: {} };
  }
}
