import Link from 'next/link';

import { formatDutchDateRange } from '@/lib/services/hajj/hajj-season-dates';
import { hajjSeasonEditPath } from '@/lib/services/hajj-seasons/hajj-season-paths';
import { describeRegistrationWindow } from '@/lib/services/hajj-seasons/hajj-season-window-text';

import type {
  HajjSeasonListItem,
  HajjSeasonStatus,
} from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: one season in the list. A draft is previewed on this host (staff only, the session
// lives here); a published season opens on its public address.

const STATUS_LABELS: Record<HajjSeasonStatus, string> = {
  draft: 'Concept',
  published: 'Gepubliceerd',
  archived: 'Gearchiveerd',
};
const LINK_CLASS = 'font-medium text-yellow-700 hover:underline';

function countLabel(count: number): string {
  return count === 1 ? '1 aanmelding' : `${count} aanmeldingen`;
}

function PublicLink({ season }: { season: HajjSeasonListItem }) {
  if (season.status === 'archived') {
    return null;
  }
  const isDraft = season.status === 'draft';
  const href = isDraft
    ? season.addresses.rihlaahPath
    : (season.addresses.rihlaahUrl ?? season.addresses.rihlaahPath);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK_CLASS}>
      {isDraft ? 'Voorbeeld' : 'Openen'}
    </a>
  );
}

export default function HajjSeasonRow({ season }: { season: HajjSeasonListItem }) {
  return (
    <li aria-label={season.name} className="rounded-lg border border-gray-200 bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-900">{season.name}</h2>
        <span className="rounded-full bg-gray-100 px-3 py-1 text-sm">
          {STATUS_LABELS[season.status]}
        </span>
      </div>
      <dl className="mt-3 grid gap-1 text-sm text-gray-700">
        <p>Hijri-jaar {season.hijriYear}</p>
        <p>{formatDutchDateRange(season.startDate, season.endDate)}</p>
        <p>{describeRegistrationWindow(season.registrationOpensAt, season.registrationClosesAt)}</p>
        <p>{countLabel(season.registrationCount)}</p>
      </dl>
      <div className="mt-4 flex gap-4">
        <Link href={hajjSeasonEditPath(season.id)} className={LINK_CLASS}>
          Bewerken
        </Link>
        <PublicLink season={season} />
      </div>
    </li>
  );
}
