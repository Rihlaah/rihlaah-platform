import { useTranslations } from 'next-intl';

import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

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
  const translate = useTranslations('hajj.analytics.kpi');
  const format = useHajjAnalyticsFormat();
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile
        label={translate('visitors.label')}
        value={format.count(kpis.visitors)}
        hint={translate('visitors.hint')}
      />
      <Tile
        label={translate('registrations.label')}
        value={format.count(kpis.registrations)}
        hint={translate('registrations.hint')}
      />
      <Tile
        label={translate('conversion.label')}
        value={format.percent(kpis.conversionPercent)}
        hint={translate('conversion.hint')}
      />
      <Tile
        label={translate('travellers.label')}
        value={format.count(kpis.travellers)}
        hint={translate('travellers.hint')}
      />
    </div>
  );
}
