import { GENERIC_FLOW_KEY } from './auth-flow-messages';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: a failed flow call carries the Dutch `message` and the catalog
// `messageKey`. Screens show the text in the active language: pass the
// translator of the `auth` namespace (`useTranslations('auth')`).

interface FailureText {
  message: string;
  messageKey?: string;
}

/** The catalog key of a failure, for state that is translated when it is drawn. */
export function flowFailureKey(failure: FailureText): string {
  return failure.messageKey ?? GENERIC_FLOW_KEY;
}

export function flowFailureText(translateAuth: Translate, failure: FailureText): string {
  return failure.messageKey ? translateAuth(failure.messageKey) : failure.message;
}
