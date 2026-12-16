'use client';

import { useTranslations } from 'next-intl';

import { joinNames } from '@/lib/i18n/format';
import { spokenLanguageNames } from '@/lib/spoken-languages';
import DataField from '@/components/forms/DataField';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useSpokenLanguageNames } from '@/hooks/useSpokenLanguageNames';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';

interface DescribeInput {
  languages: readonly string[] | null | undefined;
  nameOf: ReturnType<typeof useSpokenLanguageNames>;
  translate: Translate;
  locale: EnabledLocale;
}

function describeLanguages({ languages, nameOf, translate, locale }: DescribeInput): string {
  const names = spokenLanguageNames(languages ?? [], nameOf);
  if (names.length === 0) {
    return translate('notGiven');
  }
  const main = translate('main');
  return joinNames(
    names.map((name, index) => (index === 0 ? `${name} (${main})` : name)),
    locale,
  );
}

/** Card #735: read-only spoken languages of a pilgrim, main language first. */
export default function PilgrimSpokenLanguagesField({
  languages,
}: {
  languages: readonly string[] | null | undefined;
}) {
  const translate = useTranslations('pilgrims.spokenLanguages');
  const nameOf = useSpokenLanguageNames();
  const locale = useAppLocale();
  return (
    <DataField
      label={translate('label')}
      value={
        <bdi data-testid="pilgrim-spoken-languages">
          {describeLanguages({ languages, nameOf, translate, locale })}
        </bdi>
      }
    />
  );
}
