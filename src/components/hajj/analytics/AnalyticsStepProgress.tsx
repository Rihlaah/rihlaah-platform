import { visitorsText } from '@/lib/utils/hajj-analytics-format';

import AnalyticsBlock from './AnalyticsBlock';
import AnalyticsStepRow from './AnalyticsStepRow';

import type {
  HajjPhaseProgress,
  HajjStepProgressView,
} from '@/lib/services/hajj-analytics-dashboard/analytics-types';

function Legend() {
  return (
    <p className="mb-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-gray-700">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-5 rounded-full bg-yellow-200" />
        Geopend
      </span>
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className="h-3 w-5 rounded-full bg-yellow-600" />
        Afgerond
      </span>
    </p>
  );
}

function PhaseGroup({ phase }: { phase: HajjPhaseProgress }) {
  return (
    <div className="mb-6 last:mb-0">
      <h3 className="mb-3 text-base font-semibold text-gray-900">
        {`Fase ${phase.phase} · ${phase.title}`}
      </h3>
      <ul className="space-y-4">
        {phase.steps.map((row) => (
          <AnalyticsStepRow key={row.key} row={row} />
        ))}
      </ul>
    </div>
  );
}

function Footnote({ progress }: { progress: HajjStepProgressView }) {
  return (
    <p className="mt-5 border-t border-gray-100 pt-4 text-sm text-gray-600">
      {`‘Waar bent u nu?’ is ${progress.whereAmIVisitors} keer gebruikt om een stap te kiezen. ${visitorsText(progress.alreadyRegisteredVisitors)} klikten op ‘Ik heb mij al aangemeld’.`}
    </p>
  );
}

// Card #687: "Voortgang stappenplan": per step, who opened it and who marked it done.
export default function AnalyticsStepProgress({ progress }: { progress: HajjStepProgressView }) {
  return (
    <AnalyticsBlock
      title="Voortgang stappenplan"
      explanation="Per stap ziet u hoeveel bezoekers hem openden (lichte balk) en hoeveel hem afrondden (donkere balk)."
    >
      <Legend />
      {progress.phases.map((phase) => (
        <PhaseGroup key={phase.phase} phase={phase} />
      ))}
      <Footnote progress={progress} />
    </AnalyticsBlock>
  );
}
