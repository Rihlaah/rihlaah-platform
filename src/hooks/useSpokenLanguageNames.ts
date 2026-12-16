'use client';

import { useTranslations } from 'next-intl';

import type { SpokenLanguageNameOf } from '@/lib/spoken-languages';

/** Card #735: the name of a spoken language in the active language (`pilgrims.spokenLanguages.names`). */
export function useSpokenLanguageNames(): SpokenLanguageNameOf {
  const translate = useTranslations('pilgrims.spokenLanguages.names');
  return (code) => translate(code);
}
