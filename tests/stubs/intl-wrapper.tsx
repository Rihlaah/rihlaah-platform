import { NextIntlClientProvider } from 'next-intl';

import { DEFAULT_TIME_ZONE } from '@/lib/i18n/format';
import { type EnabledLocale, intlTagOf } from '@/lib/i18n/locale-registry';
import { loadMessages } from '@/lib/i18n/messages/load-messages';

import type { ReactNode } from 'react';

// Card #703: render a translated component the way the root layout does.
//   render(<Page />, { wrapper: await intlWrapper('nl') });
//
// A missing key or a broken message FAILS the render. next-intl would print
// the key path instead ("organization.page.page.supportLevels.priority"), and
// that is how an unreachable key reached the screen once.
function failOnMessageError(error: Error): never {
  throw error;
}

export async function intlWrapper(locale: EnabledLocale = 'nl') {
  const messages = await loadMessages(locale);
  return function IntlWrapper({ children }: { children: ReactNode }) {
    return (
      <NextIntlClientProvider
        locale={intlTagOf(locale)}
        messages={messages}
        timeZone={DEFAULT_TIME_ZONE}
        onError={failOnMessageError}
      >
        {children}
      </NextIntlClientProvider>
    );
  };
}
