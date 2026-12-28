'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { toast } from 'sonner';

import { ENABLED_LOCALES, isEnabledLocale, nativeNameOf } from '@/lib/i18n/locale-registry';
import { fetchOwnUserLocale } from '@/lib/repositories/locale/user-locale-repository';
import {
  changeLocalePreference,
  type LocaleChoice,
} from '@/lib/services/locale/locale-preference-client';
import { supabase } from '@/lib/supabase/client';
import { AccountForm, AccountSection } from '@/components/auth/AccountSection';
import { SuccessToast } from '@/components/ui/SuccessToast';

// Card #703 (CONTRACT section 4): the own language on the profile page.
// "Browser language" (automatic) is the default and is stored as no
// preference. Saving writes the profile and the cookie, then refreshes the
// server tree, so the page changes language without signing out.

const AUTOMATIC: LocaleChoice = 'automatic';
const SAVED_TOAST_DURATION_MS = 3000;

function toChoice(value: string): LocaleChoice {
  return isEnabledLocale(value) ? value : AUTOMATIC;
}

function useStoredChoice() {
  const [choice, setChoice] = useState<LocaleChoice | null>(null);
  useEffect(() => {
    let active = true;
    fetchOwnUserLocale(supabase)
      .then((stored) => active && setChoice(toChoice(stored?.preferredLocale ?? '')))
      .catch(() => active && setChoice(AUTOMATIC));
    return () => {
      active = false;
    };
  }, []);
  return [choice, setChoice] as const;
}

function useSaveChoice(onFailed: () => void) {
  const translate = useTranslations('profile.language');
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const save = async (choice: LocaleChoice) => {
    setBusy(true);
    const saved = await changeLocalePreference(supabase, choice, navigator.languages ?? []);
    setBusy(false);
    if (!saved) {
      onFailed();
      return;
    }
    toast.custom(() => <SuccessToast message={translate('saved')} />, {
      duration: SAVED_TOAST_DURATION_MS,
    });
    router.refresh();
  };
  return { busy, save };
}

export default function LanguagePreferenceSection() {
  const translate = useTranslations('profile.language');
  const translateCommon = useTranslations('common.language');
  const [choice, setChoice] = useStoredChoice();
  const [error, setError] = useState<string | null>(null);
  const { busy, save } = useSaveChoice(() => setError(translate('saveFailed')));

  return (
    <AccountSection
      id="language-heading"
      title={translate('title')}
      description={translate('description')}
    >
      <AccountForm
        onSubmit={() => choice && void save(choice)}
        error={error}
        submitLabel={translate('save')}
        busyLabel={translate('saving')}
        busy={busy}
        canSubmit={choice !== null}
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
          {translate('title')}
          <select
            value={choice ?? AUTOMATIC}
            disabled={choice === null || busy}
            onChange={(event) => {
              setError(null);
              setChoice(toChoice(event.target.value));
            }}
            className="rounded-md border border-gray-300 px-3 py-2 text-base text-gray-900"
          >
            <option value={AUTOMATIC}>{translateCommon('automatic')}</option>
            {ENABLED_LOCALES.map((code) => (
              <option key={code} value={code} lang={code}>
                {nativeNameOf(code)}
              </option>
            ))}
          </select>
        </label>
      </AccountForm>
    </AccountSection>
  );
}
