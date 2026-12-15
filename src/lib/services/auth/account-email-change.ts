import { dutchText } from '@/lib/i18n/dutch-text';
import { supabase } from '@/lib/supabase/client';
import { SUPABASE_FUNCTION_INVOKE_REGION } from '@/lib/supabase/function-region';
import { normalizeEmailAddress } from '@/lib/utils/normalize-email-address';

import {
  EMAIL_CHANGE_ERROR_KEYS,
  emailChangeErrorKey,
  GENERIC_EMAIL_CHANGE_KEY,
} from './account-email-change-keys';

/**
 * Card #587 (browser): an organizer changes the login e-mail address of a
 * person in their organization through the backend function
 * `change-account-email`, with the organizer's own session and own password
 * in the same request. The backend decides (rights, password, M6 limit,
 * address in use); this module only calls and translates the answer.
 */

export type AccountEmailTable = 'users' | 'guides' | 'pilgrims';

export interface AccountEmailChangeRequest {
  table: AccountEmailTable;
  id: string;
  newEmail: string;
  password: string;
}

export type AccountEmailChangeOutcome =
  // `message` is the Dutch text; `emailChangeErrorKey(errorCode)` is the catalog key.
  { ok: true; changed: boolean } | { ok: false; errorCode: string; message: string };

interface FunctionsInvoker {
  functions: {
    invoke: (
      name: string,
      options: { body: unknown; region: typeof SUPABASE_FUNCTION_INVOKE_REGION },
    ) => Promise<{ data: unknown; error: unknown }>;
  };
}

const dutch = dutchText('auth');

export const GENERIC_EMAIL_CHANGE_MESSAGE = dutch(GENERIC_EMAIL_CHANGE_KEY);

/** The Dutch sentence per error code. */
export const EMAIL_CHANGE_ERROR_MESSAGES: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(EMAIL_CHANGE_ERROR_KEYS).map(([code, key]) => [code, dutch(key)]),
);

export function describeEmailChangeError(errorCode: string | null): string {
  return dutch(emailChangeErrorKey(errorCode));
}

/** True when the row has a login and the form holds a different address. */
export function needsLoginEmailChange(
  row: { auth_user_id?: string | null; email?: string | null },
  newEmail: string | undefined,
): boolean {
  if (!row.auth_user_id || !newEmail) {
    return false;
  }
  return normalizeEmailAddress(newEmail) !== normalizeEmailAddress(row.email ?? '');
}

/** The answer body of a non-2xx call, when the function sent JSON. */
async function readErrorCode(error: unknown): Promise<string | null> {
  const context = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  if (typeof context?.json !== 'function') {
    return null;
  }
  try {
    const body = (await context.json()) as { error_code?: unknown } | null;
    return typeof body?.error_code === 'string' ? body.error_code : null;
  } catch {
    return null;
  }
}

function toFailure(errorCode: string | null): AccountEmailChangeOutcome {
  return {
    ok: false,
    errorCode: errorCode ?? 'unknown',
    message: describeEmailChangeError(errorCode),
  };
}

export async function changeAccountEmail(
  request: AccountEmailChangeRequest,
  client: FunctionsInvoker = supabase as unknown as FunctionsInvoker,
): Promise<AccountEmailChangeOutcome> {
  const { data, error } = await client.functions.invoke('change-account-email', {
    body: {
      target: { table: request.table, id: request.id },
      new_email: normalizeEmailAddress(request.newEmail),
      password: request.password,
    },
    region: SUPABASE_FUNCTION_INVOKE_REGION,
  });
  if (error) {
    return toFailure(await readErrorCode(error));
  }
  const body = data as { success?: unknown; changed?: unknown } | null;
  return body?.success === true ? { ok: true, changed: body.changed === true } : toFailure(null);
}
