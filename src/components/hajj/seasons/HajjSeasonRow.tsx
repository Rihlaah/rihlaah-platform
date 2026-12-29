import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { formatCalendarDateRange } from '@/lib/i18n/format';
import { hajjSeasonEditPath } from '@/lib/services/hajj-seasons/hajj-season-paths';
import { describeRegistrationWindow } from '@/lib/services/hajj-seasons/hajj-season-window-text';
import { usePublicPagesState } from '@/hooks/queries/usePublicPagesState';
import { useAppLocale } from '@/hooks/useAppLocale';

import HajjSeasonDelete from './HajjSeasonDelete';

import type { HajjSeasonListItem } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: one season in the list. A draft is previewed on this host (staff only, the session
// lives here); a published season opens on its public address.
// Card #703: texts from namespace `hajjSeasons`; dates in the reader's language.
// Card #756: no link to the Rihlaah page while the website runs on the site API (there is none).

const LINK_CLASS = 'font-medium text-yellow-700 hover:underline';

function PublicLink({ season }: { season: HajjSeasonListItem }) {
  const translate = useTranslations('hajjSeasons.row');
  const publicPagesState = usePublicPagesState();
  if (season.status === 'archived' || publicPagesState !== 'on') {
    return null;
  }
  const isDraft = season.status === 'draft';
  const href = isDraft
    ? season.addresses.rihlaahPath
    : (season.addresses.rihlaahUrl ?? season.addresses.rihlaahPath);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {isDraft ? translate('preview') : translate('open')}
    </a>
  );
}

function SeasonFacts({ season }: { season: HajjSeasonListItem }) {
  const translate = useTranslations('hajjSeasons');
  const locale = useAppLocale();
  const windowText = { translate: useTranslations('hajjSeasons.window'), locale };
  const registrationWindow = {
    opensAt: season.registrationOpensAt,
    closesAt: season.registrationClosesAt,
  };
  return (
    <dl className="mt-3 grid gap-1 text-sm text-gray-700">
      <p>{translate('row.hijriYear', { year: season.hijriYear })}</p>
      <p>{formatCalendarDateRange(season.startDate, season.endDate, locale)}</p>
      <p>{describeRegistrationWindow(registrationWindow, windowText)}</p>
      <p>{translate('row.registrations', { count: season.registrationCount })}</p>
    </dl>
  );
}

export default function HajjSeasonRow({ season }: { season: HajjSeasonListItem }) {
  const translate = useTranslations('hajjSeasons');
  return (
    <li aria-label={season.name} className="rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">
          <bdi>{season.name}</bdi>
        </h2>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          {translate(`status.${season.status}`)}
        </span>
      </div>
      <SeasonFacts season={season} />
      <div className="mt-4 flex gap-4">
        <Link href={hajjSeasonEditPath(season.id)} className={LINK_CLASS}>
          {translate('row.edit')}
        </Link>
        <PublicLink season={season} />
        <HajjSeasonDelete season={season} />
      </div>
    </li>
  );
}
