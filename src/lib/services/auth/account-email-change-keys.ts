// Card #703: the text lives in the catalog (namespace `auth`, group
// `emailChangeErrors`). Screens translate the key; the Dutch constants stay for
// plain callers and tests.
export const GENERIC_EMAIL_CHANGE_KEY = 'emailChangeErrors.generic';

/** One catalog key per error code of CONTRACT.md section 2; never backend text. */
export const EMAIL_CHANGE_ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid_request: 'emailChangeErrors.invalidRequest',
  weak_password: 'emailChangeErrors.weakPassword',
  same_password: 'emailChangeErrors.samePassword',
  unauthorized: 'emailChangeErrors.unauthorized',
  reauth_failed: 'emailChangeErrors.reauthFailed',
  forbidden: 'emailChangeErrors.forbidden',
  origin_not_allowed: 'emailChangeErrors.originNotAllowed',
  not_allowed_for_login: 'emailChangeErrors.notAllowedForLogin',
  email_unavailable: 'emailChangeErrors.emailUnavailable',
  email_in_use: 'emailChangeErrors.emailInUse',
  no_login: 'emailChangeErrors.noLogin',
  token_not_usable: 'emailChangeErrors.tokenNotUsable',
  rate_limited: 'emailChangeErrors.rateLimited',
  internal_error: GENERIC_EMAIL_CHANGE_KEY,
};

/** The catalog key of an error code. */
export function emailChangeErrorKey(errorCode: string | null): string {
  if (errorCode && Object.hasOwn(EMAIL_CHANGE_ERROR_KEYS, errorCode)) {
    return EMAIL_CHANGE_ERROR_KEYS[errorCode];
  }
  return GENERIC_EMAIL_CHANGE_KEY;
}
