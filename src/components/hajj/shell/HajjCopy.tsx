'use client';

import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';

import { informalCopyOf } from '@/lib/hajj/informal-copy';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { ReactNode } from 'react';

const InformalCopyContext = createContext(false);

type CopyValues = Record<string, string | number>;

// TEMPORARY (removed when the last screen is converted): a screen that still passes its two Dutch
// texts, formal and informal, keeps working next to the catalog keys.
export interface HajjCopy {
  (key: string, values?: CopyValues): string;
  (formalText: string, informalText: string): string;
}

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
  const copy = (first: string, second?: CopyValues | string): string => {
    if (typeof second === 'string') {
      return informal ? second : first;
    }
    const informalText = informal && locale === 'nl' ? informalCopyOf(first, second) : null;
    return informalText ?? translate(first, second);
  };
  return copy as HajjCopy;
}

type HajjTextProps = { id: string; values?: CopyValues } | { formal: string; informal: string };

export function HajjText(props: HajjTextProps) {
  const copy = useHajjCopy();
  return 'id' in props ? copy(props.id, props.values) : copy(props.formal, props.informal);
}
