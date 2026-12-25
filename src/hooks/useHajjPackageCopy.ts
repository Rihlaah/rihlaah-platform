'use client';

import { createContext, useContext } from 'react';

import { informalPackageCopyOf } from '@/lib/services/hajj-package/page/package-informal-copy';
import { useHajjCopy, useSentenceInVoice } from '@/components/hajj/shell/HajjCopy';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { PackageCopy } from '@/lib/services/hajj-package/page/package-missing';

// Card #768: the texts of the package page, keyed below `hajj.public.package`. The Celebrity skin
// (informal, always Dutch) has its own "je" text for the keys that say "u".

export const PackageInformalContext = createContext(false);

export function useHajjPackageCopy(): PackageCopy {
  const isInformal = useContext(PackageInformalContext);
  const copy = useHajjCopy();
  const locale = useAppLocale();
  return (key, values) => {
    const informal = isInformal && locale === 'nl' ? informalPackageCopyOf(key, values) : null;
    return informal ?? copy(`package.${key}`, values);
  };
}

/** A sentence of the package routes in the voice of the page. */
export function useHajjPackageSentence(): (sentence: string) => string {
  return useSentenceInVoice(useContext(PackageInformalContext));
}
