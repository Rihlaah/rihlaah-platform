import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { HAJJ_NEW_SEASON_PATH } from '@/lib/services/hajj-seasons/hajj-season-paths';

import type { Translate } from '@/lib/i18n/translate';

export type HajjEmptyKind =
  | 'no-season'
  | 'no-registrations'
  | 'no-results'
  | 'no-status-results'
  | 'no-filter-results'
  | 'empty-page';

interface HajjRegistrationsEmptyStateProps {
  kind: HajjEmptyKind;
  search?: string;
}

function messageFor(kind: HajjEmptyKind, search: string, translate: Translate): string {
  switch (kind) {
    case 'no-season':
      return translate('empty.noSeason');
    case 'no-registrations':
      return translate('empty.noRegistrations');
    case 'no-results':
      return translate('empty.noResults', { search });
    case 'no-status-results':
      return translate('empty.noStatusResults');
    case 'no-filter-results':
      return translate('empty.noFilterResults');
    case 'empty-page':
      return translate('empty.emptyPage');
  }
}

export default function HajjRegistrationsEmptyState({
  kind,
  search = '',
}: HajjRegistrationsEmptyStateProps) {
  const translate = useTranslations('hajj.dashboard');
  return (
    <div className="py-12 text-center">
      <p className="text-base text-gray-500">{messageFor(kind, search, translate)}</p>
      {kind === 'no-season' && (
        <Link
          href={HAJJ_NEW_SEASON_PATH}
          className="mt-4 inline-block rounded-lg bg-yellow-500 px-5 py-2 font-medium text-white hover:bg-yellow-600"
        >
          {translate('newSeason')}
        </Link>
      )}
    </div>
  );
}
