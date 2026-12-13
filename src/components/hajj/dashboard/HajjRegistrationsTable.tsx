'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import LocalDateTime from '@/components/time-zone/LocalDateTime';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjRegistrationsTableProps {
  rows: HajjRegistrationListRow[];
}

// Below md only number and name stay (the row arrow needs the room); the rest is on the detail page.
const LESSER_COLUMN = 'hidden md:table-cell';
const EMAIL_MAX_WIDTH = 'block max-w-[10rem] truncate';
const NAME_MAX_WIDTH = 'block max-w-[6rem] truncate md:max-w-[10rem]';

function yesNo(value: boolean): string {
  return value ? 'Ja' : 'Nee';
}

const COLUMNS: Column<HajjRegistrationListRow>[] = [
  {
    header: 'Aanmeldnummer',
    render: (row) => (
      <Link
        href={hajjRegistrationDashboardPath(row.id)}
        onClick={(event) => event.stopPropagation()}
        className="font-medium text-gray-900 underline decoration-yellow-400 underline-offset-2"
      >
        {row.registrationNumber}
      </Link>
    ),
  },
  {
    header: 'Naam',
    render: (row) => (
      <span className={`mx-auto ${NAME_MAX_WIDTH}`} title={row.name}>
        {row.name}
      </span>
    ),
  },
  {
    header: 'E-mail',
    render: (row) => (
      <span className={`mx-auto ${EMAIL_MAX_WIDTH}`} title={row.email}>
        {row.email}
      </span>
    ),
    className: LESSER_COLUMN,
  },
  { header: 'Telefoon', render: (row) => row.phone, className: LESSER_COLUMN },
  { header: 'Medereizigers', render: (row) => row.companionCount, className: LESSER_COLUMN },
  { header: 'Pasfoto', render: (row) => yesNo(row.hasPhoto), className: LESSER_COLUMN },
  {
    header: 'Paspoortkopie',
    render: (row) => yesNo(row.hasPassportCopy),
    className: LESSER_COLUMN,
  },
  {
    header: 'Aangemeld op',
    render: (row) => <LocalDateTime value={row.createdAt} />,
    className: LESSER_COLUMN,
  },
];

export default function HajjRegistrationsTable({ rows }: HajjRegistrationsTableProps) {
  const router = useRouter();
  return (
    <DashboardTable
      maskRows
      data={rows}
      columns={COLUMNS}
      onRowClick={(row) => router.push(hajjRegistrationDashboardPath(row.id))}
      getRowId={(row) => row.id}
      scrollRegionLabel="Aanmeldingen"
      compact
    />
  );
}
