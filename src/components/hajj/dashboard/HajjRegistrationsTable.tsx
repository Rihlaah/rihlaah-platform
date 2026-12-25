'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import HajjCompleteness from './HajjCompleteness';
import HajjStatusBadge from './HajjStatusBadge';

import type { Translate } from '@/lib/i18n/translate';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjRegistrationsTableProps {
  rows: HajjRegistrationListRow[];
}

// Below md only number and name stay (the row arrow needs the room); the rest is on the detail page.
const LESSER_COLUMN = 'hidden md:table-cell';
const EMAIL_MAX_WIDTH = 'block max-w-[10rem] truncate';
const NAME_MAX_WIDTH = 'block max-w-[6rem] truncate md:max-w-[10rem]';

function identityColumns(translate: Translate): Column<HajjRegistrationListRow>[] {
  return [
    {
      header: translate('registrationNumber'),
      render: (row) => (
        <Link
          href={hajjRegistrationDashboardPath(row.id)}
          onClick={(event) => event.stopPropagation()}
          className="font-medium text-gray-900 underline decoration-yellow-400 underline-offset-2"
        >
          <bdi>{row.registrationNumber}</bdi>
        </Link>
      ),
    },
    {
      header: translate('name'),
      render: (row) => (
        <>
          <span className={`mx-auto ${NAME_MAX_WIDTH}`} title={row.name}>
            {row.name}
          </span>
          {row.changedByCustomer && (
            <span className="mt-1 inline-block rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800">
              {translate('changedByCustomer')}
            </span>
          )}
        </>
      ),
    },
    {
      header: translate('email'),
      render: (row) => (
        <span className={`mx-auto ${EMAIL_MAX_WIDTH}`} title={row.email}>
          <bdi>{row.email}</bdi>
        </span>
      ),
      className: LESSER_COLUMN,
    },
  ];
}

function detailColumns(translate: Translate): Column<HajjRegistrationListRow>[] {
  const yesNo = (value: boolean) => (value ? translate('yes') : translate('no'));
  return [
    {
      header: translate('phone'),
      render: (row) => <bdi>{row.phone}</bdi>,
      className: LESSER_COLUMN,
    },
    {
      header: translate('companions'),
      render: (row) => row.companionCount,
      className: LESSER_COLUMN,
    },
    { header: translate('photo'), render: (row) => yesNo(row.hasPhoto), className: LESSER_COLUMN },
    {
      header: translate('passportCopy'),
      render: (row) => yesNo(row.hasPassportCopy),
      className: LESSER_COLUMN,
    },
    {
      header: translate('createdAt'),
      render: (row) => <LocalDateTime value={row.createdAt} />,
      className: LESSER_COLUMN,
    },
  ];
}

function statusColumns(translate: Translate): Column<HajjRegistrationListRow>[] {
  return [
    {
      header: translate('status'),
      render: (row) => <HajjStatusBadge status={row.status} />,
      className: LESSER_COLUMN,
    },
    {
      header: translate('package'),
      render: (row) => row.packageName ?? '-',
      className: LESSER_COLUMN,
    },
    {
      header: translate('completeness'),
      render: (row) => <HajjCompleteness missing={row.missing} />,
      className: LESSER_COLUMN,
    },
  ];
}

function moment(value: string | null) {
  return value ? <LocalDateTime value={value} /> : '-';
}

function linkColumns(translate: Translate): Column<HajjRegistrationListRow>[] {
  return [
    {
      header: translate('linkSentAt'),
      render: (row) => moment(row.packageRequestSentAt),
      className: LESSER_COLUMN,
    },
    {
      header: translate('reminders'),
      render: (row) => row.reminderCount,
      className: LESSER_COLUMN,
    },
    {
      header: translate('submittedAt'),
      render: (row) => moment(row.submittedAt),
      className: LESSER_COLUMN,
    },
  ];
}

function columnsFor(translate: Translate): Column<HajjRegistrationListRow>[] {
  return [
    ...identityColumns(translate),
    ...statusColumns(translate),
    ...detailColumns(translate),
    ...linkColumns(translate),
  ];
}

export default function HajjRegistrationsTable({ rows }: HajjRegistrationsTableProps) {
  const router = useRouter();
  const translate = useTranslations('hajj.dashboard.table');
  return (
    <DashboardTable
      maskRows
      data={rows}
      columns={columnsFor(translate)}
      onRowClick={(row) => router.push(hajjRegistrationDashboardPath(row.id))}
      getRowId={(row) => row.id}
      scrollRegionLabel={translate('label')}
      compact
    />
  );
}
