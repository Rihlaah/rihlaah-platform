'use client';

import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';

import HajjRegistrationRow, { CENTRED, LESSER_CELL } from './HajjRegistrationRow';

import type { HajjSelection } from '@/hooks/useHajjSelection';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjRegistrationsTableProps {
  rows: HajjRegistrationListRow[];
  selection: HajjSelection;
}

const COLUMNS = [
  { key: 'registration', className: 'text-start' },
  { key: 'customer', className: CENTRED },
  { key: 'travellers', className: `${LESSER_CELL} ${CENTRED}` },
  { key: 'package', className: `${LESSER_CELL} ${CENTRED}` },
  { key: 'status', className: `hidden sm:table-cell ${CENTRED}` },
  { key: 'progress', className: `${LESSER_CELL} ${CENTRED} w-1/4` },
] as const;

function HeaderRow({ selection }: { selection: HajjSelection }) {
  const translate = useTranslations('hajj.dashboard.table');
  return (
    <tr>
      <th className="w-12 py-3 ps-4 text-start">
        <label className="inline-flex p-2">
          <input
            type="checkbox"
            className="h-4 w-4 accent-yellow-500"
            aria-label={translate('selectPage')}
            checked={selection.isPageSelected}
            onChange={selection.togglePage}
          />
        </label>
      </th>
      {COLUMNS.map(({ key, className }) => (
        <th key={key} className={`px-3 py-3 font-medium ${className}`}>
          {translate(key)}
        </th>
      ))}
      <th className="w-10" aria-hidden="true" />
    </tr>
  );
}

/** Card #764: the registrations, without scrolling sideways. */
export default function HajjRegistrationsTable({ rows, selection }: HajjRegistrationsTableProps) {
  const translate = useTranslations('hajj.dashboard.table');
  return (
    <table className="w-full text-base" aria-label={translate('label')}>
      <thead className="border-y border-gray-200 bg-gray-50 text-sm text-gray-600">
        <HeaderRow selection={selection} />
      </thead>
      <tbody className="divide-y divide-gray-200" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
        {rows.map((row) => (
          <HajjRegistrationRow key={row.id} row={row} selection={selection} />
        ))}
      </tbody>
    </table>
  );
}
