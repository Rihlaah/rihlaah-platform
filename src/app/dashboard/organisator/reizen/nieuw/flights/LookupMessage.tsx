import { useTranslations } from 'next-intl';

import { useLeftToRight } from '@/hooks/useMoney';

import type { LookupMessage as Message } from '../hooks/use-journey-lookup';

/** Why a lookup gave no flight, next to the form instead of in a browser alert. */
export function LookupMessage({ message }: { message: Message | null }) {
  const translate = useTranslations('trips.create.flights');
  const isolate = useLeftToRight();
  if (!message) {
    return null;
  }
  const text =
    message.key === 'notFound'
      ? translate('notFound', {
          count: message.numbers.length,
          numbers: isolate(message.numbers.join(', ')),
        })
      : translate(message.key);
  return (
    <p
      role="alert"
      className="mt-4 rounded-lg border border-orange-300 bg-orange-50 px-4 py-3 text-orange-900"
    >
      {text}
    </p>
  );
}
