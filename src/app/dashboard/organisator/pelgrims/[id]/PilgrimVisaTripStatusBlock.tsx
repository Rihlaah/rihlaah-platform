'use client';

import Link from 'next/link';

import { getVisaCardMessage } from '@/lib/visa/visa-board-logic';
import { formatDateNl } from '@/lib/visa/visa-dates';
import { buildVisaBoardTripUrl, VISA_COLUMN_LABELS } from '@/lib/visa/visa-labels';
import { useVisaBoardForPilgrim } from '@/hooks/queries/useVisaBoard';

import type { BoardColumn, VisaBoardRow } from '@/lib/types/visa-board';

const COLUMN_CHIP_CLASSES: Record<BoardColumn, string> = {
  to_request: 'bg-gray-100 text-gray-800',
  requested: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
};

function TripStatusRow({ row }: { row: VisaBoardRow }) {
  const message = getVisaCardMessage(row);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3">
      <div>
        <p className="font-medium text-gray-900">{row.trip_name}</p>
        <p className="text-sm text-gray-500">
          {formatDateNl(row.trip_start_date)} – {formatDateNl(row.trip_end_date)}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex rounded-full px-2 text-xs leading-5 font-semibold ${COLUMN_CHIP_CLASSES[row.board_column]}`}
        >
          {VISA_COLUMN_LABELS[row.board_column]}
        </span>
        {message && <span className="text-sm text-gray-600">{message.text}</span>}
        <Link
          href={buildVisaBoardTripUrl(row.trip_id)}
          className="text-sm font-medium text-yellow-500 hover:text-yellow-600"
        >
          Bekijk op het Visumbord
        </Link>
      </div>
    </li>
  );
}

export default function PilgrimVisaTripStatusBlock({ pilgrimId }: { pilgrimId: string }) {
  const { data } = useVisaBoardForPilgrim(pilgrimId);
  const rows = data ?? [];

  return (
    <div className="mt-8">
      <h3 className="mb-2 text-lg font-semibold text-gray-900">Visumstatus per reis</h3>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">Geen geplande reizen</p>
      ) : (
        <ul className="divide-y divide-gray-200">
          {rows.map((row) => (
            <TripStatusRow key={row.trip_id} row={row} />
          ))}
        </ul>
      )}
    </div>
  );
}
