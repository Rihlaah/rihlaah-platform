import { useTranslations } from 'next-intl';

import { NEUTRAL_BUTTON, PRIMARY_BUTTON } from './ui/styles';

import type { WizardStep } from './domain/step-problem';

interface WizardFooterProps {
  step: WizardStep;
  isSaving: boolean;
  onPrevious: () => void;
  onNext: () => void;
}

const NEXT_LABELS = {
  flights: 'nav.toStays',
  stays: 'nav.toRooms',
  rooms: 'nav.toSchedule',
  schedule: 'nav.create',
} as const;

export function WizardFooter({ step, isSaving, onPrevious, onNext }: WizardFooterProps) {
  const translate = useTranslations('trips.create');
  return (
    <div className="mt-6 flex flex-wrap justify-between gap-3">
      <button type="button" onClick={onPrevious} disabled={isSaving} className={NEUTRAL_BUTTON}>
        {translate('nav.previous')}
      </button>
      <button type="button" onClick={onNext} disabled={isSaving} className={PRIMARY_BUTTON}>
        {isSaving ? translate('nav.creating') : translate(NEXT_LABELS[step])}
      </button>
    </div>
  );
}
