'use client';

import { useTranslations } from 'next-intl';

type CopyValues = Record<string, string | number>;

export type HajjCopy = (key: string, values?: CopyValues) => string;

/** Text of the `hajj.public` catalog by key; every skin reads the same texts. */
export function useHajjCopy(): HajjCopy {
  const translate = useTranslations('hajj.public');
  return (key, values) => translate(key, values);
}

/** One text of the catalog, for a server component. */
export function HajjText({ id, values }: { id: string; values?: CopyValues }) {
  const copy = useHajjCopy();
  return copy(id, values);
}
