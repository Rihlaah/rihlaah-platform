'use client';

import { useState } from 'react';

import { formatCount } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjClickRow } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

const TOP_ROWS = 10;

function ClicksTable({ rows }: { rows: HajjClickRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-base">
        <caption className="sr-only">Klikken per onderdeel van de pagina</caption>
        <thead>
          <tr className="border-b border-gray-200 text-sm text-gray-600">
            <th scope="col" className="py-2 pr-3 font-medium">
              Onderdeel
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              Bezoekers
            </th>
            <th scope="col" className="py-2 pl-3 text-right font-medium">
              Klikken
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-gray-100 last:border-0">
              <th scope="row" className="py-2 pr-3 font-normal break-words text-gray-900">
                {row.label}
              </th>
              <td className="px-3 py-2 text-right tabular-nums">{formatCount(row.visitors)}</td>
              <td className="py-2 pl-3 text-right tabular-nums">{formatCount(row.clicks)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ShowAllToggle({
  total,
  showAll,
  onToggle,
}: {
  total: number;
  showAll: boolean;
  onToggle: () => void;
}) {
  if (total <= TOP_ROWS) {
    return null;
  }
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={showAll}
      className="mt-3 rounded-lg border border-gray-300 px-4 py-2 text-base font-medium text-gray-700 hover:bg-gray-50"
    >
      {showAll ? 'Toon minder' : `Toon alles (${total})`}
    </button>
  );
}

// Card #687: "Waar klikken bezoekers op": the 10 most used buttons and links, the rest on request.
export default function AnalyticsClicksTable({ rows }: { rows: HajjClickRow[] }) {
  const [showAll, setShowAll] = useState(false);
  return (
    <AnalyticsBlock
      title="Waar klikken bezoekers op"
      explanation="De knoppen en links waar bezoekers het meest op klikken. ‘Bezoekers’ telt mensen, ‘Klikken’ telt alle klikken."
    >
      {rows.length === 0 ? (
        <p className="text-base text-gray-600">Nog geen klikken in deze periode.</p>
      ) : (
        <>
          <ClicksTable rows={showAll ? rows : rows.slice(0, TOP_ROWS)} />
          <ShowAllToggle
            total={rows.length}
            showAll={showAll}
            onToggle={() => setShowAll(!showAll)}
          />
        </>
      )}
    </AnalyticsBlock>
  );
}
