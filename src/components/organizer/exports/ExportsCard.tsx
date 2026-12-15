'use client';

import { useState } from 'react';

import SectionTitle from '@/components/layout/SectionTitle';
import { useExportText } from '@/hooks/useExportText';

import type { ExportRowConfig } from '@/lib/exports/export-rows';

function ExportRow({ row, onOpen }: { row: ExportRowConfig; onOpen: () => void }) {
  const { localize } = useExportText();
  const reasonId = `export-reason-${row.id}`;
  return (
    <div
      className="flex flex-col gap-3 border-b border-[#c2c2c2] pb-4 last:border-b-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
      data-testid={`export-row-${row.id}`}
    >
      <div className="min-w-0">
        <p className="text-lg font-medium text-gray-700">{localize(row.title)}</p>
        <p className="text-sm text-gray-500">{localize(row.description)}</p>
        {row.disabledReason && (
          <p id={reasonId} className="mt-1 text-sm text-gray-500">
            {localize(row.disabledReason)}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onOpen}
        disabled={row.disabledReason !== null}
        aria-describedby={row.disabledReason ? reasonId : undefined}
        className="shrink-0 rounded-lg bg-yellow-400 px-5 py-2 font-medium text-gray-900 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {localize(row.buttonLabel)}
      </button>
    </div>
  );
}

/** "Exports" card on the trip page: one row per export, each with its own modal. */
export default function ExportsCard({ rows }: { rows: ExportRowConfig[] }) {
  const [openRowId, setOpenRowId] = useState<string | null>(null);
  const { translate } = useExportText();
  const openRow = rows.find((row) => row.id === openRowId);

  return (
    <div className="flex flex-col rounded-lg bg-white p-6 shadow" data-testid="exports-card">
      <SectionTitle title={translate('card.title')} className="mb-6" />
      <div className="space-y-4">
        {rows.map((row) => (
          <ExportRow key={row.id} row={row} onOpen={() => setOpenRowId(row.id)} />
        ))}
      </div>
      {openRow?.renderModal({ isOpen: true, onClose: () => setOpenRowId(null) })}
    </div>
  );
}
