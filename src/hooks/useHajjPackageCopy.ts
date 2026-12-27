'use client';

import { useHajjCopy } from '@/components/hajj/shell/HajjCopy';

import type { PackageCopy } from '@/lib/services/hajj-package/page/package-missing';

/** Card #768: the texts of the package page, keyed below `hajj.public.package`. */
export function useHajjPackageCopy(): PackageCopy {
  const copy = useHajjCopy();
  return (key, values) => copy(`package.${key}`, values);
}
