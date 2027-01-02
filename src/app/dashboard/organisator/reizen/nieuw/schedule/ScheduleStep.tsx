import { useTranslations } from 'next-intl';

import { scheduleDaysOf, withScheduleTime } from '../domain/schedule';
import { useDayLabel } from '../hooks/use-day-label';
import { NightsWarning } from '../stays/NightsWarning';
import { CARD_TITLE } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { ScheduleRow } from './ScheduleRow';
import { TripSummaryCard } from './TripSummaryCard';

import type { TripWizard } from '../hooks/use-trip-wizard';

interface ScheduleStepProps {
  wizard: TripWizard;
  /** False once the trip exists: the saved parts no longer follow an edit. */
  canEdit: boolean;
}

/** Step 4: the schedule as the pilgrims get it, to check before the trip is created (card #853). */
export function ScheduleStep({ wizard, canEdit }: ScheduleStepProps) {
  const translate = useTranslations('trips.create.schedule');
  const dayLabel = useDayLabel();
  const { trip, mode, schedule, update } = wizard;
  return (
    <div className="space-y-5">
      <TripSummaryCard trip={trip} mode={mode} />
      <NightsWarning
        data={trip}
        settings={schedule}
        className="rounded-xl border border-orange-300 bg-orange-50 px-4 py-3"
      />
      <WizardCard>
        <h2 className={CARD_TITLE}>{translate('title')}</h2>
        <p className="mt-1.5 mb-3 text-gray-600">{translate('help')}</p>
        {scheduleDaysOf(trip).map(({ date, rows }) => (
          <div
            key={date}
            className="grid gap-2 border-t border-gray-200 py-4.5 sm:grid-cols-[11rem_1fr]"
          >
            <h3 className="font-bold text-gray-900 sm:pt-3">{dayLabel(date)}</h3>
            <ul>
              {rows.map((row, index) => (
                <ScheduleRow
                  key={`${row.text.key}-${index}`}
                  row={row}
                  onChangeTime={
                    canEdit
                      ? (edit, time) => update((data) => withScheduleTime(data, edit, time))
                      : undefined
                  }
                />
              ))}
            </ul>
          </div>
        ))}
      </WizardCard>
    </div>
  );
}
