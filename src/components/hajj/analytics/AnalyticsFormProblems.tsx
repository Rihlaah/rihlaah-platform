import { formatCount } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBlock from './AnalyticsBlock';

import type { HajjFormProblemsView } from '@/lib/services/hajj-analytics-dashboard/analytics-types';

// Card #687: "Problemen in het formulier": why registrations were refused. Rendered only when
// there is at least one refusal.
export default function AnalyticsFormProblems({ problems }: { problems: HajjFormProblemsView }) {
  return (
    <AnalyticsBlock
      title="Problemen in het formulier"
      explanation={`Bezoekers drukten ${formatCount(problems.attempts)} keer op ‘Versturen’. Hieronder ziet u waarom het ${formatCount(problems.errorCount)} keer niet lukte.`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-base">
          <caption className="sr-only">Redenen waarom een aanmelding niet werd verstuurd</caption>
          <thead>
            <tr className="border-b border-gray-200 text-sm text-gray-600">
              <th scope="col" className="py-2 pr-3 font-medium">
                Probleem
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Bezoekers
              </th>
              <th scope="col" className="py-2 pl-3 text-right font-medium">
                Keer
              </th>
            </tr>
          </thead>
          <tbody>
            {problems.rows.map((row) => (
              <tr key={row.label} className="border-b border-gray-100 last:border-0">
                <th scope="row" className="py-2 pr-3 font-normal text-gray-900">
                  {row.label}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{formatCount(row.visitors)}</td>
                <td className="py-2 pl-3 text-right tabular-nums">{formatCount(row.count)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AnalyticsBlock>
  );
}
