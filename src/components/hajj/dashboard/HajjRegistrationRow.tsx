'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { ChevronRight } from 'lucide-react';

import { isOpenRegistration } from '@/lib/services/hajj-dashboard/registration-status';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import HajjProgressCell from './HajjProgressCell';
import HajjStatusBadge from './HajjStatusBadge';

import type { HajjSelection } from '@/hooks/useHajjSelection';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const CELL = 'px-3 py-4 align-middle';
/** Not on a small screen: it is on the detail page. */
export const LESSER_CELL = 'hidden lg:table-cell';
/** Card #764: every column after the registration number is centred, heading and content. */
export const CENTRED = 'text-center';

interface HajjRegistrationRowProps {
  row: HajjRegistrationListRow;
  selection: HajjSelection;
}

function SelectCell({ row, selection }: HajjRegistrationRowProps) {
  const translate = useTranslations('hajj.dashboard.table');
  const isOpen = isOpenRegistration(row.status);
  return (
    <td className="py-4 ps-4 align-middle">
      {/* The whole cell is the target: a click beside the box must not open the registration. */}
      <label className="inline-flex p-2" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          className="h-4 w-4 accent-yellow-500"
          aria-label={translate('selectRow', { number: row.registrationNumber })}
          checked={isOpen && selection.isSelected(row.id)}
          disabled={!isOpen}
          onChange={() => selection.toggle(row)}
        />
      </label>
    </td>
  );
}

function CustomerCell({ row }: { row: HajjRegistrationListRow }) {
  const translate = useTranslations('hajj.dashboard.table');
  return (
    <td className={`${CELL} ${CENTRED} min-w-0`}>
      <span className="block font-medium text-gray-900">{row.name}</span>
      <span className="block text-sm break-all text-gray-600">
        <bdi>{row.email}</bdi>
        {row.phone && (
          <>
            {' · '}
            <bdi className="whitespace-nowrap">{row.phone}</bdi>
          </>
        )}
      </span>
      {row.changedByCustomer && (
        <span className="mt-1 inline-block rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800">
          {translate('changedByCustomer')}
        </span>
      )}
    </td>
  );
}

function PackageCell({ row }: { row: HajjRegistrationListRow }) {
  const translate = useTranslations('hajj.dashboard.table');
  return (
    <td className={`${CELL} ${LESSER_CELL} ${CENTRED} font-medium text-gray-900`}>
      {row.packageName ?? (
        <>
          <span aria-hidden="true">—</span>
          <span className="sr-only">{translate('none')}</span>
        </>
      )}
    </td>
  );
}

export default function HajjRegistrationRow({ row, selection }: HajjRegistrationRowProps) {
  const router = useRouter();
  const translate = useTranslations('hajj.dashboard.table');
  const path = hajjRegistrationDashboardPath(row.id);
  return (
    <tr onClick={() => router.push(path)} className="cursor-pointer hover:bg-gray-50">
      <SelectCell row={row} selection={selection} />
      <td className={CELL}>
        <Link
          href={path}
          onClick={(event) => event.stopPropagation()}
          className="font-bold text-gray-900 underline decoration-yellow-400 underline-offset-4"
        >
          <bdi>{row.registrationNumber}</bdi>
        </Link>
        <span className="block text-sm text-gray-600">
          <LocalDateTime value={row.createdAt} format="date" />
        </span>
      </td>
      <CustomerCell row={row} />
      <td className={`${CELL} ${LESSER_CELL} ${CENTRED} text-gray-900`}>{row.travellerCount}</td>
      <PackageCell row={row} />
      <td className={`${CELL} ${CENTRED} hidden sm:table-cell`}>
        <HajjStatusBadge status={row.displayStatus} />
      </td>
      <td className={`${CELL} ${LESSER_CELL} ${CENTRED}`}>
        <HajjProgressCell row={row} />
      </td>
      <td className="py-4 pe-4 text-end align-middle">
        <ChevronRight
          role="img"
          aria-label={translate('openRow', { number: row.registrationNumber })}
          className="text-title inline h-5 w-5 rtl:rotate-180"
        />
      </td>
    </tr>
  );
}
