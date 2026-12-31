'use client';

import { createContext, useContext } from 'react';
import { useTranslations } from 'next-intl';

import type { PackageCopy } from '@/lib/services/hajj-package/page/package-missing';

/**
 * True on the Celebrity Hajj page, which has the texts of celebrityhajj.nl where they differ. A text
 * only that page has is asked for as `celebrity.<key>`.
 */
export const CelebrityPackageCopyContext = createContext(false);

/** Card #768: the texts of the package page, keyed below `hajj.public.package`. */
export function useHajjPackageCopy(): PackageCopy {
  const isCelebrity = useContext(CelebrityPackageCopyContext);
  const translate = useTranslations('hajj.public');
  return (key, values) => {
    const own = `package.celebrity.${key}`;
    const path = isCelebrity && translate.has(own) ? own : `package.${key}`;
    return translate(path, values);
  };
}
