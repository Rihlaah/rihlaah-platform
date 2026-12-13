'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Languages } from 'lucide-react';

import { writeLocaleCookie } from '@/lib/i18n/locale-cookie';
import {
  directionOf,
  ENABLED_LOCALES,
  isEnabledLocale,
  nativeNameOf,
} from '@/lib/i18n/locale-registry';
import { useAppLocale } from '@/hooks/useAppLocale';

// Card #703: the language choice on pages without a profile (auth pages, the
// default public pages). An explicit choice lives in the rihlaah_locale
// cookie; router.refresh() re-renders the server tree in the new language.

interface LanguageSwitcherProps {
  className?: string;
}

export default function LanguageSwitcher({ className = '' }: LanguageSwitcherProps) {
  const translate = useTranslations('common.language');
  const locale = useAppLocale();
  const router = useRouter();

  const chooseLanguage = (value: string) => {
    if (!isEnabledLocale(value) || value === locale) {
      return;
    }
    writeLocaleCookie(value);
    router.refresh();
  };

  return (
    <label
      className={`inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-700 shadow-sm ${className}`}
    >
      <Languages aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span className="sr-only">{translate('label')}</span>
      <select
        value={locale}
        onChange={(event) => chooseLanguage(event.target.value)}
        className="bg-transparent pe-1 focus:outline-none"
      >
        {ENABLED_LOCALES.map((code) => (
          <option key={code} value={code} lang={code} dir={directionOf(code)}>
            {nativeNameOf(code)}
          </option>
        ))}
      </select>
    </label>
  );
}
