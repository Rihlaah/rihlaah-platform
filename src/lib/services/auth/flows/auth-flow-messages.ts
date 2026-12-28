import { dutchText } from '@/lib/i18n/dutch-text';

/**
 * Card #587: the text of every answer the password and e-mail functions can
 * give. The backend sends a code (CONTRACT.md section 2), never text; nothing
 * the backend or GoTrue says is ever shown. One map, one place.
 *
 * Card #703: the map points at catalog keys (namespace `auth`). A screen
 * translates a failure's `messageKey` with `useTranslations('auth')` (see
 * flow-failure-text.ts); the exported constants and `message` are the Dutch
 * text, for callers without a language (tests, the proxy).
 */

/** The Dutch translator of the `auth` catalog, for text without a language. */
export const dutchAuthText = dutchText('auth');

export const GENERIC_FLOW_KEY = 'flowErrors.generic';

export const GENERIC_FLOW_MESSAGE = dutchAuthText(GENERIC_FLOW_KEY);
export const RATE_LIMITED_MESSAGE = dutchAuthText('flowErrors.rateLimited');
export const REAUTH_FAILED_MESSAGE = dutchAuthText('flowErrors.reauthFailed');
export const INVALID_EMAIL_MESSAGE = dutchAuthText('flowErrors.invalidEmail');
export const SAME_PASSWORD_MESSAGE = dutchAuthText('flowErrors.samePassword');
export const CAPTCHA_REQUIRED_MESSAGE = dutchAuthText('flowErrors.captchaRequired');
export const CAPTCHA_FAILED_MESSAGE = dutchAuthText('flowErrors.captchaFailed');
export const NO_LOGIN_MESSAGE = dutchAuthText('flowErrors.noLogin');

/** Per error code: the catalog key (in `auth`) of its text. */
const FLOW_ERROR_KEYS: Readonly<Record<string, string>> = {
  invalid_request: GENERIC_FLOW_KEY,
  weak_password: 'flowErrors.weakPassword',
  same_password: 'flowErrors.samePassword',
  unauthorized: 'flowErrors.unauthorized',
  reauth_failed: 'flowErrors.reauthFailed',
  forbidden: 'flowErrors.forbidden',
  origin_not_allowed: GENERIC_FLOW_KEY,
  not_allowed_for_login: GENERIC_FLOW_KEY,
  email_unavailable: GENERIC_FLOW_KEY,
  email_in_use: GENERIC_FLOW_KEY,
  no_login: 'flowErrors.noLogin',
  account_pages_missing: 'flowErrors.accountPagesMissing',
  token_not_usable: 'flowErrors.tokenNotUsable',
  rate_limited: 'flowErrors.rateLimited',
  mfa_code_invalid: 'flowErrors.mfaCodeInvalid',
  captcha_required: 'flowErrors.captchaRequired',
  captcha_failed: 'flowErrors.captchaFailed',
  try_again: GENERIC_FLOW_KEY,
  internal_error: GENERIC_FLOW_KEY,
  network_error: GENERIC_FLOW_KEY,
};

/** Catalog key of an error code; a call may override single codes with its own keys. */
export function flowErrorKey(
  errorCode: string | null,
  overrides: Readonly<Record<string, string>> = {},
): string {
  if (errorCode && Object.hasOwn(overrides, errorCode)) {
    return overrides[errorCode];
  }
  if (errorCode && Object.hasOwn(FLOW_ERROR_KEYS, errorCode)) {
    return FLOW_ERROR_KEYS[errorCode];
  }
  return GENERIC_FLOW_KEY;
}

/** Dutch text for an error code; unknown or missing codes give the generic line. */
export function describeFlowError(
  errorCode: string | null,
  overrides: Readonly<Record<string, string>> = {},
): string {
  return dutchAuthText(flowErrorKey(errorCode, overrides));
}

export type LinkTokenStatus = 'valid' | 'used' | 'expired' | 'revoked' | 'invalid';

const LINK_TOKEN_STATUSES: readonly string[] = ['valid', 'used', 'expired', 'revoked', 'invalid'];

/** Anything the backend sends that is not a known status counts as `invalid`. */
export function toLinkTokenStatus(value: unknown): LinkTokenStatus {
  return typeof value === 'string' && LINK_TOKEN_STATUSES.includes(value)
    ? (value as LinkTokenStatus)
    : 'invalid';
}

export type LinkKind = 'password-reset' | 'email-change' | 'email-change-cancel';

const LINK_KIND_GROUPS: Readonly<Record<LinkKind, string>> = {
  'password-reset': 'passwordReset',
  'email-change': 'emailChange',
  'email-change-cancel': 'emailChangeCancel',
};

/** Catalog key of the explanation for a link that cannot be used (a valid status counts as invalid). */
export function unusableLinkKey(kind: LinkKind, status: LinkTokenStatus): string {
  return `linkProblems.${LINK_KIND_GROUPS[kind]}.${status === 'valid' ? 'invalid' : status}`;
}

/** Dutch explanation for a link that cannot be used. */
export function describeUnusableLink(kind: LinkKind, status: LinkTokenStatus): string {
  return dutchAuthText(unusableLinkKey(kind, status));
}

export const LEGACY_RESET_LINK_KEY = 'linkProblems.legacyReset';

export const LEGACY_RESET_LINK_MESSAGE = dutchAuthText(LEGACY_RESET_LINK_KEY);
