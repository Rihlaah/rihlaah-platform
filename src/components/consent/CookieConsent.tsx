'use client';

import { useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { applyTagConsent } from '@/lib/analytics/tag-consent';
import {
  type AnalyticsConsent,
  isConsentRequiredHost,
  readAnalyticsConsent,
  subscribeToAnalyticsConsent,
  writeAnalyticsConsent,
} from '@/lib/consent/analytics-consent';
import { applyVisitorConsent } from '@/lib/observability/posthog/posthog-client';
import { isPersonalHajjPage } from '@/lib/observability/posthog/posthog-enable-gate';
import { RIHLAAH_PRIVACY_URL } from '@/lib/services/hajj-registration-form/registration-form-config';

// Card #670: the consent banner of the public pages, and the way back to it.
// Both choices look the same on purpose.

const CHOICE_BUTTON =
  'flex-1 cursor-pointer rounded-md border border-neutral-900 bg-neutral-900 px-5 py-2 text-sm font-semibold text-white hover:bg-neutral-700 focus-visible:ring-2 focus-visible:ring-neutral-500 focus-visible:ring-offset-2 focus-visible:outline-none sm:flex-none';

// `off` covers the server render, the app host and a build without PostHog, where nothing is shown.
type ConsentState = AnalyticsConsent | 'undecided' | 'off';

function clientConsentState(): ConsentState {
  if (!isConsentRequiredHost(window.location.hostname)) {
    return 'off';
  }
  return readAnalyticsConsent() ?? 'undecided';
}

const serverConsentState = (): ConsentState => 'off';

function choose(choice: AnalyticsConsent): void {
  writeAnalyticsConsent(choice);
  applyVisitorConsent(choice);
  applyTagConsent(choice);
}

function Banner({ onChoose }: { onChoose: (choice: AnalyticsConsent) => void }) {
  const translate = useTranslations('public.consent');
  return (
    <section
      aria-label={translate('title')}
      // Above the pages' own fixed bars, so the choice is never hidden behind them.
      className="fixed inset-x-0 bottom-0 z-[100] max-h-[60vh] overflow-y-auto border-t border-neutral-200 bg-white p-4 text-neutral-900 shadow-[0_-4px_16px_rgba(0,0,0,0.12)]"
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-3 sm:flex-row sm:items-center">
        <p className="text-sm leading-snug">
          {translate('body')}{' '}
          <a
            href={RIHLAAH_PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
          >
            {translate('privacy')}
          </a>
        </p>
        <div className="flex gap-2">
          <button type="button" className={CHOICE_BUTTON} onClick={() => onChoose('rejected')}>
            {translate('reject')}
          </button>
          <button type="button" className={CHOICE_BUTTON} onClick={() => onChoose('accepted')}>
            {translate('accept')}
          </button>
        </div>
      </div>
    </section>
  );
}

export default function CookieConsent() {
  const translate = useTranslations('public.consent');
  const pathname = usePathname();
  const state = useSyncExternalStore(
    subscribeToAnalyticsConsent,
    clientConsentState,
    serverConsentState,
  );
  const [isReopened, setReopened] = useState(false);

  if (state === 'off' || isPersonalHajjPage(pathname)) {
    return null;
  }

  if (state === 'undecided' || isReopened) {
    return (
      <Banner
        onChoose={(choice) => {
          setReopened(false);
          choose(choice);
        }}
      />
    );
  }

  // In the page flow, so it covers nothing; the padding clears the mobile price bar.
  return (
    <div className="bg-white px-4 pt-3 pb-28 text-center md:pb-3">
      <button
        type="button"
        className="cursor-pointer text-xs text-neutral-600 underline"
        onClick={() => setReopened(true)}
      >
        {translate('settings')}
      </button>
    </div>
  );
}
