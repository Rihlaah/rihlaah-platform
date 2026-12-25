'use client';

import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';

import { informalCopyOf } from '@/lib/hajj/informal-copy';
import { informalSentenceOf } from '@/lib/hajj/informal-sentence';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { ReactNode } from 'react';

const InformalCopyContext = createContext(false);

type CopyValues = Record<string, string | number>;

export type HajjCopy = (key: string, values?: CopyValues) => string;

// Shared form/guide controls keep the same voice as the season's editorial copy.
export function HajjCopyProvider({
  informal,
  children,
}: {
  informal: boolean;
  children: ReactNode;
}) {
  return <InformalCopyContext value={informal}>{children}</InformalCopyContext>;
}

/**
 * Text of the `hajj.public` catalog by key. The Celebrity skin (informal, always Dutch) has its own
 * voice for some keys (src/lib/hajj/informal-copy.ts); every other text, and every other language,
 * comes from the catalog.
 */
export function useHajjCopy(): HajjCopy {
  const informal = useContext(InformalCopyContext);
  const translate = useTranslations('hajj.public');
  const locale = useAppLocale();
  return (key, values) => {
    const informalText = informal && locale === 'nl' ? informalCopyOf(key, values) : null;
    return informalText ?? translate(key, values);
  };
}

/** A sentence of the API in the chosen voice; only Dutch has a "je" one. */
export function useSentenceInVoice(informal: boolean): (sentence: string) => string {
  const translate = useTranslations('hajj.public');
  const locale = useAppLocale();
  return (sentence) =>
    informal && locale === 'nl'
      ? informalSentenceOf(sentence, (key) => String(translate.raw(key)))
      : sentence;
}

/** A sentence of the API in the voice of the page: "je" in the Celebrity skin. */
export function useHajjSentence(): (sentence: string) => string {
  return useSentenceInVoice(useContext(InformalCopyContext));
}

export function HajjText({ id, values }: { id: string; values?: CopyValues }) {
  const copy = useHajjCopy();
  return copy(id, values);
}
