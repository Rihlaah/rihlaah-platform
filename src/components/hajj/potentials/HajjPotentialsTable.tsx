'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { hajjPotentialDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import HajjPotentialStatusBadge from './HajjPotentialStatusBadge';

import type { HajjPotentialListRow } from '@/lib/services/hajj-potentials/potential-types';

const CELL = 'px-3 py-3 align-top';
const LESSER = 'hidden lg:table-cell';
const COLUMNS = [
  { key: 'name', className: '' },
  { key: 'contact', className: 'hidden md:table-cell' },
  { key: 'filled', className: 'hidden sm:table-cell' },
  { key: 'photos', className: LESSER },
  { key: 'comments', className: LESSER },
  { key: 'status', className: '' },
  { key: 'firstSeen', className: 'hidden xl:table-cell' },
  { key: 'lastActivity', className: 'hidden sm:table-cell' },
] as const;

type ColumnKey = (typeof COLUMNS)[number]['key'];

function PhotosText({ row }: { row: HajjPotentialListRow }) {
  const translate = useTranslations('hajj.dashboard.potentials.photos');
  if (row.hasPhoto && row.hasPassportCopy) {
    return translate('both');
  }
  if (row.hasPhoto) {
    return translate('photo');
  }
  return row.hasPassportCopy ? translate('passport') : translate('none');
}

function NameLink({ row }: { row: HajjPotentialListRow }) {
  const translate = useTranslations('hajj.dashboard.potentials.table');
  return (
    <Link href={hajjPotentialDashboardPath(row.id)} className="font-medium text-gray-900 underline">
      {row.name ? <bdi>{row.name}</bdi> : translate('noName')}
    </Link>
  );
}

function Contact({ row }: { row: HajjPotentialListRow }) {
  const translate = useTranslations('hajj.dashboard.potentials.table');
  if (!row.email && !row.phone) {
    return <span className="text-gray-500">{translate('noContact')}</span>;
  }
  return (
    <>
      {[row.email, row.phone].filter(Boolean).map((value) => (
        <bdi key={value} className="block break-all">
          {value}
        </bdi>
      ))}
    </>
  );
}

function CellContent({ row, column }: { row: HajjPotentialListRow; column: ColumnKey }) {
  const translate = useTranslations('hajj.dashboard.potentials.table');
  switch (column) {
    case 'name':
      return <NameLink row={row} />;
    case 'contact':
      return <Contact row={row} />;
    case 'filled':
      return translate('filledOf', { filled: row.filled, needed: row.needed });
    case 'photos':
      return <PhotosText row={row} />;
    case 'comments':
      return row.commentCount;
    case 'status':
      return <HajjPotentialStatusBadge status={row.status} />;
    case 'firstSeen':
      return <LocalDateTime value={row.createdAt} />;
    case 'lastActivity':
      return <LocalDateTime value={row.lastActivityAt} />;
  }
}

/** Card #860: what visitors typed, the last active first, without scrolling sideways. */
export default function HajjPotentialsTable({ rows }: { rows: HajjPotentialListRow[] }) {
  const translate = useTranslations('hajj.dashboard.potentials.table');
  return (
    <table className="w-full text-start text-base" aria-label={translate('label')}>
      <thead className="border-y border-gray-200 bg-gray-50 text-sm text-gray-600">
        <tr>
          {COLUMNS.map(({ key, className }) => (
            <th key={key} className={`${CELL} text-start font-medium ${className}`}>
              {translate(key)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-200" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
        {rows.map((row) => (
          <tr key={row.id}>
            {COLUMNS.map(({ key, className }) => (
              <td key={key} className={`${CELL} ${className}`}>
                <CellContent row={row} column={key} />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
