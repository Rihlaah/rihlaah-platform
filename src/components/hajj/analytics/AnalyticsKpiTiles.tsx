import { formatCount, formatPercent } from '@/lib/utils/hajj-analytics-format';

import type { HajjKpiView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

interface TileProps {
  label: string;
  value: string;
  hint: string;
}

function Tile({ label, value, hint }: TileProps) {
  return (
    <div className="rounded-xl bg-white p-5 text-center shadow-sm">
      <div className="text-base text-gray-600">{label}</div>
      <div className="my-1 text-4xl font-bold text-yellow-500 tabular-nums">{value}</div>
      <div className="text-sm text-gray-500">{hint}</div>
    </div>
  );
}

// Card #687: the four totals of the chosen period.
export default function AnalyticsKpiTiles({ kpis }: { kpis: HajjKpiView }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        label="Bezoekers"
        value={formatCount(kpis.visitors)}
        hint="Elke bezoeker telt één keer"
      />
      <Tile
        label="Aanmeldingen"
        value={formatCount(kpis.registrations)}
        hint="Verstuurde aanmeldingen"
      />
      <Tile
        label="Conversie"
        value={formatPercent(kpis.conversionPercent)}
        hint="Bezoekers die zich aanmeldden"
      />
      <Tile
        label="Reizigers totaal"
        value={formatCount(kpis.travellers)}
        hint="Aanmelders en medereizigers"
      />
    </div>
  );
}
