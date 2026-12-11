import { supabase } from '@/lib/supabase/client';
import { SUPABASE_FUNCTION_INVOKE_REGION } from '@/lib/supabase/function-region';
import { normalizeEmailAddress } from '@/lib/utils/normalize-email-address';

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
  { ok: true; changed: boolean } | { ok: false; errorCode: string; message: string };

interface FunctionsInvoker {
  functions: {
    invoke: (
      name: string,
      options: { body: unknown; region: typeof SUPABASE_FUNCTION_INVOKE_REGION },
    ) => Promise<{ data: unknown; error: unknown }>;
  };
}

export const GENERIC_EMAIL_CHANGE_MESSAGE =
  'Het inlog-e-mailadres kon niet worden gewijzigd. Probeer het later opnieuw.';

/** One Dutch sentence per error code of CONTRACT.md section 2; never backend text. */
export const EMAIL_CHANGE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  invalid_request: 'Dit e-mailadres is niet geldig. Controleer het en probeer het opnieuw.',
  weak_password: 'Het wachtwoord voldoet niet aan de eisen.',
  same_password: 'Het nieuwe wachtwoord moet anders zijn dan het huidige.',
  unauthorized: 'Je sessie is verlopen. Log opnieuw in en probeer het nog eens.',
  reauth_failed: 'Het wachtwoord is onjuist. Probeer het opnieuw.',
  forbidden: 'Je mag het inlog-e-mailadres van deze persoon niet wijzigen.',
  origin_not_allowed: 'Deze wijziging is vanaf deze pagina niet toegestaan.',
  not_allowed_for_login:
    'Dit inlogaccount wordt ook buiten jullie organisatie gebruikt. Vraag Rihlaah om het e-mailadres te wijzigen.',
  email_unavailable: 'Dit e-mailadres kan niet worden gebruikt. Kies een ander e-mailadres.',
  email_in_use: 'Dit e-mailadres is al in gebruik.',
  no_login: 'Deze persoon heeft geen inlogaccount. Sla het e-mailadres op de gewone manier op.',
  token_not_usable: 'Deze link is niet meer geldig.',
  rate_limited: 'Te veel pogingen. Wacht een kwartier en probeer het dan opnieuw.',
  internal_error: GENERIC_EMAIL_CHANGE_MESSAGE,
};

export function describeEmailChangeError(errorCode: string | null): string {
  if (errorCode && Object.hasOwn(EMAIL_CHANGE_ERROR_MESSAGES, errorCode)) {
    return EMAIL_CHANGE_ERROR_MESSAGES[errorCode];
  }
  return GENERIC_EMAIL_CHANGE_MESSAGE;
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
