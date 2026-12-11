'use client';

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

import { formatCount, formatDay } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjDailyPoint } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

const CHART_HEIGHT = 280;
const VISITORS_COLOR = '#eab308';
const REGISTRATIONS_COLOR = '#1f2937';

function DailyBarChart({ points }: { points: HajjDailyPoint[] }) {
  return (
    <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
      <BarChart data={points.map((point) => ({ ...point, label: formatDay(point.day) }))}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="label" tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} width={32} tick={{ fontSize: 12 }} />
        <Tooltip />
        <Legend />
        <Bar dataKey="visitors" name="Bezoekers" fill={VISITORS_COLOR} />
        <Bar dataKey="registrations" name="Aanmeldingen" fill={REGISTRATIONS_COLOR} />
      </BarChart>
    </ResponsiveContainer>
  );
}

function DailyNumbers({ points }: { points: HajjDailyPoint[] }) {
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-base font-medium text-gray-700">
        Toon de cijfers per dag
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-base">
          <caption className="sr-only">Bezoekers en aanmeldingen per dag</caption>
          <thead>
            <tr className="border-b border-gray-200 text-sm text-gray-600">
              <th scope="col" className="py-2 pr-3 font-medium">
                Dag
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Bezoekers
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Aanmeldingen
              </th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.day} className="border-b border-gray-100 last:border-0">
                <th scope="row" className="py-2 pr-3 font-normal text-gray-900">
                  {formatDay(point.day)}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{formatCount(point.visitors)}</td>
                <td className="py-2 pl-3 text-right tabular-nums">
                  {formatCount(point.registrations)}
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
  return (
    <AnalyticsBlock
      title="Bezoekers en aanmeldingen per dag"
      explanation="Per dag het aantal bezoekers (geel) en het aantal aanmeldingen (donker)."
    >
      {points.length === 0 ? (
        <p className="text-base text-gray-600">Nog geen gegevens in deze periode.</p>
      ) : (
        <>
          <DailyBarChart points={points} />
          <DailyNumbers points={points} />
        </>
      )}
    </AnalyticsBlock>
  );
}
