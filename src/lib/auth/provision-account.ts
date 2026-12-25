import 'server-only';

import { withFunctionRegion } from '@/lib/supabase/function-region';

import { APP_DISABLED_CODE } from './app-disabled';
import { RIHLAAH_LOGIN_APP_ID } from './login-app';

/**
 * Card #587: the one way the platform finds or creates a login. The backend
 * function `provision-account` looks the address up exactly, creates a login
 * without a usable password when there is none, and mails the owner when an
 * existing login joins another organization. The caller authorizes the actor
 * first and creates its own users/guides/pilgrims rows with the returned id.
 * The id and `created` stay on the server: never return them to a browser.
 *
 * Card #817: in a company with its own app a guide, pilgrim or app organizer gets
 * the login of that app, and organizers and marketers keep the Rihlaah login. One address can
 * so have two logins, and two `users` rows, in one company. Always use the row
 * of the returned `authUserId`; never look one up by address to change its login.
 */

export type ProvisionRole = 'organizer' | 'guide' | 'pilgrim' | 'marketer' | 'app_organizer';

export interface ProvisionAccountInput {
  email: string;
  organizationId: string;
  role: ProvisionRole;
  /** Auth user id of the organizer/admin acting; null for public booking completion. */
  actorAuthUserId: string | null;
  notifyExistingOwner?: boolean;
}

/** Roles that work on the platform, so always on the Rihlaah login. */
const PLATFORM_ROLES: readonly ProvisionRole[] = ['organizer', 'marketer'];

/** A login and the app it belongs to (`rihlaah` for the Rihlaah login). */
export interface AppLogin {
  authUserId: string;
  appId: string;
}

export interface ProvisionedAccount extends AppLogin {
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
  if (body?.detail === APP_DISABLED_CODE) {
    return APP_DISABLED_CODE;
  }
  const code = body?.error_code;
  return typeof code === 'string' && code ? code : 'internal_error';
}

function toProvisionedAccount(body: Record<string, unknown> | null): ProvisionedAccount {
  const isValid =
    body?.success === true &&
    typeof body.auth_user_id === 'string' &&
    typeof body.app_id === 'string' &&
    body.app_id !== '' &&
    typeof body.created === 'boolean' &&
    typeof body.never_signed_in === 'boolean';
  if (!isValid) {
    throw new ProvisionAccountError(HTTP_OK, 'invalid_response');
  }
  return {
    authUserId: body.auth_user_id as string,
    appId: body.app_id as string,
    created: body.created as boolean,
    neverSignedIn: body.never_signed_in as boolean,
  };
}

// An app login must never get a users row with a platform role.
function assertLoginFitsRole(account: ProvisionedAccount, role: ProvisionRole): void {
  if (PLATFORM_ROLES.includes(role) && account.appId !== RIHLAAH_LOGIN_APP_ID) {
    throw new ProvisionAccountError(HTTP_OK, 'wrong_login_app');
  }
}

/** Finds or creates the login for `email`. Throws `ProvisionAccountError` on any failure. */
export async function provisionAccount(input: ProvisionAccountInput): Promise<ProvisionedAccount> {
  const response = await postProvisionRequest(input);
  const body = await readJson(response);
  if (response.status !== HTTP_OK) {
    throw new ProvisionAccountError(response.status, readErrorCode(body));
  }
  const account = toProvisionedAccount(body);
  assertLoginFitsRole(account, input.role);
  return account;
}
