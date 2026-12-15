'use client';

import { useTranslations } from 'next-intl';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { useHajjAnalyticsFormat } from '@/hooks/useHajjAnalyticsFormat';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjDailyPoint } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

const CHART_HEIGHT = 280;
const VISITORS_COLOR = '#eab308';
const REGISTRATIONS_COLOR = '#1f2937';

// A chart reads left to right in every language, so the wrapper stays ltr.
function DailyBarChart({ points }: { points: HajjDailyPoint[] }) {
  const translate = useTranslations('hajj.analytics.daily');
  const format = useHajjAnalyticsFormat();
  return (
    <div dir="ltr">
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <BarChart data={points.map((point) => ({ ...point, label: format.day(point.day) }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} width={32} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Legend />
          <Bar dataKey="visitors" name={translate('visitors')} fill={VISITORS_COLOR} />
          <Bar
            dataKey="registrations"
            name={translate('registrations')}
            fill={REGISTRATIONS_COLOR}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function DailyNumbers({ points }: { points: HajjDailyPoint[] }) {
  const translate = useTranslations('hajj.analytics.daily');
  const format = useHajjAnalyticsFormat();
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-base font-medium text-gray-700">
        {translate('showNumbers')}
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-base">
          <caption className="sr-only">{translate('caption')}</caption>
          <thead>
            <tr className="border-b border-gray-200 text-sm text-gray-600">
              <th scope="col" className="py-2 pe-3 text-start font-medium">
                {translate('day')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {translate('visitors')}
              </th>
              <th scope="col" className="py-2 ps-3 text-end font-medium">
                {translate('registrations')}
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.day} className="border-b border-gray-100 last:border-0">
                <th scope="row" className="py-2 pe-3 text-start font-normal text-gray-900">
                  {format.day(point.day)}
                </th>
                <td className="px-3 py-2 text-end tabular-nums">{format.count(point.visitors)}</td>
                <td className="py-2 ps-3 text-end tabular-nums">
                  {format.count(point.registrations)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// Card #687: "Bezoekers en aanmeldingen per dag".
export default function AnalyticsDailyChart({ points }: { points: HajjDailyPoint[] }) {
  const translate = useTranslations('hajj.analytics.daily');
  return (
    <AnalyticsBlock title={translate('title')} explanation={translate('explanation')}>
      {points.length === 0 ? (
        <p className="text-base text-gray-600">{translate('empty')}</p>
      ) : (
        <>
          <DailyBarChart points={points} />
          <DailyNumbers points={points} />
        </>
      )}
    </AnalyticsBlock>
  );
}
