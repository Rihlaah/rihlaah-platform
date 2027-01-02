import { useTranslations } from 'next-intl';

import { CARD_TITLE, OUTLINED_BUTTON, PRIMARY_BUTTON } from '../ui/styles';
import { WizardCard } from '../ui/WizardCard';
import { CopyTripCard } from './CopyTripCard';

import type { TripCreationData } from '../domain/wizard-data';
import type { TripScheduleSettings } from '@/lib/utils/trip-schedule-settings';

interface StartScreenProps {
  organizationId: string;
  settings: TripScheduleSettings;
  hasDraft: boolean;
  onContinueDraft: () => void;
  onStartEmpty: () => void;
  onCopied: (data: TripCreationData) => void;
}

/** Start with an empty trip or with a copy of an earlier one (card #853). */
export function StartScreen({
  hasDraft,
  onContinueDraft,
  onStartEmpty,
  ...copy
}: StartScreenProps) {
  const translate = useTranslations('trips.create.start');
  return (
    <div className="space-y-6">
      {hasDraft && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yellow-400 bg-yellow-50 p-4 sm:px-6">
          <p className="text-gray-900">{translate('draftText')}</p>
          <button type="button" onClick={onContinueDraft} className={OUTLINED_BUTTON}>
            {translate('continueDraft')}
          </button>
        </div>
      )}
      <div className="grid items-start gap-6 md:grid-cols-2">
        <WizardCard className="sm:p-7">
          <h2 className={CARD_TITLE}>{translate('newTitle')}</h2>
          <p className="mt-4 mb-4 text-gray-600">{translate('newText')}</p>
          <button type="button" onClick={onStartEmpty} className={PRIMARY_BUTTON}>
            {translate('newAction')}
          </button>
        </WizardCard>
        <CopyTripCard {...copy} />
      </div>
    </div>
  );
}
