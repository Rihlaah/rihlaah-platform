import { dutchText } from '@/lib/i18n/dutch-text';

import type { ActivationErrorCode } from './activation-api';
import type { Translate } from '@/lib/i18n/translate';

// Copy for every activation error_code (card #618). Shared by the /activeren
// page and the organizer's "Activatielink opnieuw versturen". Card #703: the
// text lives in the catalog (namespace `auth`); a caller without a language
// gets the Dutch text.

const GENERIC_ERROR_KEY = 'flowErrors.generic';

const ACTIVATION_ERROR_KEYS: Record<ActivationErrorCode, string> = {
  invalid_request: 'activation.errors.invalidRequest',
  method_not_allowed: GENERIC_ERROR_KEY,
  rate_limited: 'activation.errors.rateLimited',
  weak_password: 'flowErrors.weakPassword',
  token_not_usable: 'activation.errors.tokenNotUsable',
  invalid_token: 'activation.errors.invalidToken',
  token_still_valid: 'activation.errors.tokenStillValid',
  already_activated: 'activation.errors.alreadyActivated',
  user_not_found: 'activation.errors.userNotFound',
  unauthorized: 'flowErrors.unauthorized',
  forbidden: 'activation.errors.forbidden',
  send_failed: 'activation.errors.sendFailed',
  account_pages_missing: 'flowErrors.accountPagesMissing',
  captcha_required: 'flowErrors.captchaRequired',
  captcha_failed: 'flowErrors.captchaFailed',
  try_again: GENERIC_ERROR_KEY,
  internal_error: GENERIC_ERROR_KEY,
  network_error: 'activation.errors.networkError',
};

/** Catalog key (namespace `auth`) of the text for an error code. */
export function activationErrorKey(errorCode: ActivationErrorCode): string {
  return ACTIVATION_ERROR_KEYS[errorCode] ?? GENERIC_ERROR_KEY;
}

/** The text for an error code in the language of `translate` (Dutch by default). */
export function activationErrorMessage(
  errorCode: ActivationErrorCode,
  translate: Translate = dutchText('auth'),
): string {
  return translate(activationErrorKey(errorCode));
}
