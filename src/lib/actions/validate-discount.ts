'use server';

import { resolveRequestAppLocale } from '@/lib/i18n/server/request-app-locale';
import { translatorFor } from '@/lib/i18n/server/translator';
import { validateDiscountCode as validateDiscount } from '@/lib/services/discount/discount-validation-orchestrator';

// Card #703: the answer is written in the language of the request (Dutch on a
// custom-template page, where the request language is forced to Dutch).
export async function validateDiscountCode(
  ...args: [
    code: string,
    organizationId: string,
    tripId: string,
    totalAmount: number,
    paxCount: number,
  ]
) {
  const [code, organizationId, tripId, totalAmount, paxCount] = args;
  const locale = await resolveRequestAppLocale();
  const translate = await translatorFor(locale);
  return validateDiscount(
    { code, organizationId, tripId, totalAmount, paxCount },
    { locale, translate },
  );
}
