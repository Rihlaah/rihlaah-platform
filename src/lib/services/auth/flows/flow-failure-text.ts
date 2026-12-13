import type { Translate } from '@/lib/i18n/translate';

// Card #703: a failed flow call carries the Dutch `message` and the catalog
// `messageKey`. Screens show the text in the active language: pass the
// translator of the `auth` namespace (`useTranslations('auth')`).

interface FailureText {
  message: string;
  messageKey?: string;
}

export function flowFailureText(translateAuth: Translate, failure: FailureText): string {
  return failure.messageKey ? translateAuth(failure.messageKey) : failure.message;
}
