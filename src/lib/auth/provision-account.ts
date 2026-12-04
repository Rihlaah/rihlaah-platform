import 'server-only';

import { withFunctionRegion } from '@/lib/supabase/function-region';

/**
 * Card #587: the one way the platform finds or creates a login. The backend
 * function `provision-account` looks the address up exactly, creates a login
 * without a usable password when there is none, and mails the owner when an
 * existing login joins another organization. The caller authorizes the actor
 * first and creates its own users/guides/pilgrims rows with the returned id.
 * The id and `created` stay on the server: never return them to a browser.
 */

export type ProvisionRole = 'organizer' | 'guide' | 'pilgrim' | 'marketer';

export interface ProvisionAccountInput {
  email: string;
  organizationId: string;
  role: ProvisionRole;
  /** Auth user id of the organizer/admin acting; null for public booking completion. */
  actorAuthUserId: string | null;
  notifyExistingOwner?: boolean;
}

export interface ProvisionedAccount {
  authUserId: string;
  created: boolean;
  neverSignedIn: boolean;
}

/** Non-200 or unreadable answer. `errorCode` is the backend code, never a GoTrue message. */
export class ProvisionAccountError extends Error {
  readonly status: number;
  readonly errorCode: string;

  constructor(status: number, errorCode: string) {
    super(`provision-account failed (${status} ${errorCode})`);
    this.name = 'ProvisionAccountError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

const FUNCTION_PATH = '/functions/v1/provision-account';
const SERVER_KEY_HEADER = 'x-rihlaah-server-key';
const HTTP_OK = 200;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing ${name} environment variable`);
  }
  return value;
}

function buildHeaders(): Record<string, string> {
  return {
    apikey: requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
    'Content-Type': 'application/json',
    [SERVER_KEY_HEADER]: requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  };
}

function buildBody(input: ProvisionAccountInput): string {
  return JSON.stringify({
    email: input.email,
    organization_id: input.organizationId,
    role: input.role,
    actor_auth_user_id: input.actorAuthUserId,
    notify_existing_owner: input.notifyExistingOwner ?? true,
  });
}

async function postProvisionRequest(input: ProvisionAccountInput): Promise<Response> {
  const url = withFunctionRegion(`${requireEnv('NEXT_PUBLIC_SUPABASE_URL')}${FUNCTION_PATH}`);
  const request = { method: 'POST', headers: buildHeaders(), body: buildBody(input) };
  try {
    return await fetch(url, { ...request, cache: 'no-store' });
  } catch {
    throw new ProvisionAccountError(0, 'network_error');
  }
}

async function readJson(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await response.json();
    return body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function readErrorCode(body: Record<string, unknown> | null): string {
  const code = body?.error_code;
  return typeof code === 'string' && code ? code : 'internal_error';
}

function toProvisionedAccount(body: Record<string, unknown> | null): ProvisionedAccount {
  const isValid =
    body?.success === true &&
    typeof body.auth_user_id === 'string' &&
    typeof body.created === 'boolean' &&
    typeof body.never_signed_in === 'boolean';
  if (!isValid) {
    throw new ProvisionAccountError(HTTP_OK, 'invalid_response');
  }
  return {
    authUserId: body.auth_user_id as string,
    created: body.created as boolean,
    neverSignedIn: body.never_signed_in as boolean,
  };
}

/** Finds or creates the login for `email`. Throws `ProvisionAccountError` on any failure. */
export async function provisionAccount(input: ProvisionAccountInput): Promise<ProvisionedAccount> {
  const response = await postProvisionRequest(input);
  const body = await readJson(response);
  if (response.status !== HTTP_OK) {
    throw new ProvisionAccountError(response.status, readErrorCode(body));
  }
  return toProvisionedAccount(body);
}
