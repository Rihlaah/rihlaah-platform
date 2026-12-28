import { VisaRpcError } from '@/lib/visa/visa-labels';

import type { Translate } from '@/lib/i18n/translate';

// Card #703: a visa RPC failure shown in the reader's language. `translate` is
// the `pilgrims.visas` translator. A raw technical error keeps its own text,
// as before the card.

export function visaErrorText(error: unknown, translate: Translate, fallbackKey: string): string {
  if (error instanceof VisaRpcError) {
    return translate(`rpcErrors.${error.code ?? 'generic'}`);
  }
  return error instanceof Error ? error.message : translate(fallbackKey);
}
