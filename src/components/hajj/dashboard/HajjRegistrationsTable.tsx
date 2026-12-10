'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { formatDateTimeNumeric } from '@/lib/utils/date-time';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjRegistrationsTableProps {
  rows: HajjRegistrationListRow[];
}

const LONG_TEXT = 'max-w-xs whitespace-normal break-words';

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
  { header: 'Naam', render: (row) => row.name, className: LONG_TEXT },
  { header: 'E-mail', render: (row) => row.email, className: LONG_TEXT },
  { header: 'Telefoon', render: (row) => row.phone },
  { header: 'Medereizigers', render: (row) => row.companionCount },
  { header: 'Pasfoto', render: (row) => yesNo(row.hasPhoto) },
  { header: 'Paspoortkopie', render: (row) => yesNo(row.hasPassportCopy) },
  { header: 'Aangemeld op', render: (row) => formatDateTimeNumeric(row.createdAt) },
];

export default function HajjRegistrationsTable({ rows }: HajjRegistrationsTableProps) {
  const router = useRouter();
  return (
    <DashboardTable
      data={rows}
      columns={COLUMNS}
      onRowClick={(row) => router.push(hajjRegistrationDashboardPath(row.id))}
      getRowId={(row) => row.id}
      scrollRegionLabel="Aanmeldingen"
    />
  );
}
