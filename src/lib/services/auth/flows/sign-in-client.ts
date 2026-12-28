import { withCaptchaToken } from '@/lib/captcha/captcha-request-body';
import { supabase } from '@/lib/supabase/client';

import { dutchAuthText } from './auth-flow-messages';
import { callAuthFunction, type FlowResult } from './auth-function-call';
import { getSignInDeviceId } from './sign-in-device-id';

// Card #587: the browser signs in through the backend gateway `auth-sign-in`
// (CONTRACT.md 12.3), never through GoTrue directly. The backend decides about
// blocks and roles; this module only calls, installs the session and
// translates codes. A block looks exactly like a wrong password.

const SIGN_IN_UNAVAILABLE_KEY = 'flowErrors.signInUnavailable';

export const WRONG_CREDENTIALS_MESSAGE = dutchAuthText('flowErrors.wrongCredentials');
export const WEB_ROLE_REFUSED_MESSAGE = dutchAuthText('flowErrors.roleNotAllowed');
export const ACCOUNT_INACTIVE_MESSAGE = dutchAuthText('flowErrors.accountInactive');
export const SIGN_IN_UNAVAILABLE_MESSAGE = dutchAuthText('flowErrors.signInUnavailable');
// Card #691: one line for a wrong, expired or already used code. It never says
// which of the three it was, and a blocked account gets the normal line above.
export const MFA_CODE_INVALID_MESSAGE = dutchAuthText('flowErrors.mfaCodeInvalid');
/** The answer code of the gateway when the password was right and a code is needed. */
export const MFA_REQUIRED_CODE = 'mfa_required';

const SIGN_IN_MESSAGE_KEYS: Readonly<Record<string, string>> = {
  invalid_credentials: 'flowErrors.wrongCredentials',
  role_not_allowed: 'flowErrors.roleNotAllowed',
  account_inactive: 'flowErrors.accountInactive',
  try_again: SIGN_IN_UNAVAILABLE_KEY,
  mfa_code_invalid: 'flowErrors.mfaCodeInvalid',
  captcha_required: 'flowErrors.captchaRequired',
  captcha_failed: 'flowErrors.captchaFailed',
};

export interface SignInInput {
  email: string;
  password: string;
  /** Card #691: the 6-digit code of the authenticator app. */
  mfaCode?: string;
  /** Card #691: one of the 10 recovery codes (used instead of `mfaCode`). */
  recoveryCode?: string;
  /** Turnstile token, only once the backend asked for one (card #690). */
  captchaToken?: string | null;
}

export interface SignedInUser {
  id: string;
  /** Card #691: set when a recovery code was spent; 2FA is then switched off. */
  recoveryCodeUsed?: boolean;
}

function messageKeyFor(errorCode: string): string {
  return Object.hasOwn(SIGN_IN_MESSAGE_KEYS, errorCode)
    ? SIGN_IN_MESSAGE_KEYS[errorCode]
    : SIGN_IN_UNAVAILABLE_KEY;
}

function unavailable(errorCode: string): FlowResult<SignedInUser> {
  const messageKey = messageKeyFor(errorCode);
  return { ok: false, errorCode, message: dutchAuthText(messageKey), messageKey };
}

async function installSession(body: Record<string, unknown>): Promise<FlowResult<SignedInUser>> {
  const session = body.session as { access_token?: unknown; refresh_token?: unknown } | undefined;
  const user = body.user as { id?: unknown } | undefined;
  if (
    typeof session?.access_token !== 'string' ||
    typeof session.refresh_token !== 'string' ||
    typeof user?.id !== 'string'
  ) {
    return unavailable('internal_error');
  }
  const { error } = await supabase.auth.setSession({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
  if (error) {
    return unavailable('internal_error');
  }
  const signedIn: SignedInUser = { id: user.id };
  if (body.recovery_code_used === true) {
    signedIn.recoveryCodeUsed = true;
  }
  return { ok: true, data: signedIn };
}

function secondFactorFields(input: SignInInput): Record<string, string> {
  if (input.recoveryCode) {
    return { recovery_code: input.recoveryCode };
  }
  return input.mfaCode ? { mfa_code: input.mfaCode } : {};
}

/** Signs in through `auth-sign-in`; the session is installed only on a 200. */
export async function signInThroughGateway(input: SignInInput): Promise<FlowResult<SignedInUser>> {
  const answer = await callAuthFunction({
    name: 'auth-sign-in',
    body: withCaptchaToken(
      {
        email: input.email,
        password: input.password,
        client: 'platform',
        device_id: getSignInDeviceId(),
        ...secondFactorFields(input),
      },
      input.captchaToken,
    ),
  });
  if (!answer.ok) {
    return unavailable(answer.errorCode);
  }
  return installSession(answer.data);
}
