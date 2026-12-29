'use client';

import { useTranslations } from 'next-intl';

import { isolateLeftToRight } from '@/lib/i18n/bidi';
import { joinNames } from '@/lib/i18n/format';
import { useAppLocale } from '@/hooks/useAppLocale';

interface PartialTokenHeadingProps {
  names: string[];
}

/** Card #647: a partial link asks for the data of a few persons only. */
export default function PartialTokenHeading({ names }: PartialTokenHeadingProps) {
  const translate = useTranslations('public.completeProfile');
  const locale = useAppLocale();
  return (
    <h2
      data-testid="partial-token-heading"
      className="mb-6 text-2xl font-semibold break-words text-gray-900"
    >
      {translate('partialHeading', {
        names: joinNames(
          names.map((name) => isolateLeftToRight(name, locale)),
          locale,
        ),
      })}
    </h2>
  );
}
