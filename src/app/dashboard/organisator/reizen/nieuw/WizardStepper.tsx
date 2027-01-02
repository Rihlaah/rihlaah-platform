import { useTranslations } from 'next-intl';

import { WIZARD_STEPS } from './domain/step-problem';

import type { WizardStep } from './domain/step-problem';

function StepNumber({
  number,
  isReached,
  isDone,
}: {
  number: number;
  isReached: boolean;
  isDone: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full text-sm font-bold text-gray-900 ${isReached ? 'bg-yellow-400' : 'bg-gray-200'}`}
    >
      {isDone ? '✓' : number}
    </span>
  );
}

const nameClass = (isCurrent: boolean, isDone: boolean): string => {
  if (isCurrent) {
    return 'font-bold text-gray-900';
  }
  return `hidden sm:inline ${isDone ? 'text-gray-900' : 'text-gray-600'}`;
};

/** Where the organizer is: done, current and coming steps. */
export function WizardStepper({ current }: { current: WizardStep }) {
  const translate = useTranslations('trips.create');
  const currentIndex = WIZARD_STEPS.indexOf(current);
  return (
    <ol aria-label={translate('progress')} className="mb-6 flex gap-2 sm:grid sm:grid-cols-4">
      {WIZARD_STEPS.map((step, index) => {
        const isCurrent = index === currentIndex;
        const isDone = index < currentIndex;
        const name = translate(`steps.${step}`);
        return (
          <li
            key={step}
            aria-current={isCurrent ? 'step' : undefined}
            aria-label={isDone ? translate('stepDone', { step: name }) : name}
            className={`flex items-center gap-2.5 border-b-3 pb-2.5 sm:ps-3.5 ${isCurrent ? 'flex-auto border-yellow-400' : 'w-12 border-gray-200 sm:w-auto'}`}
          >
            <StepNumber number={index + 1} isReached={index <= currentIndex} isDone={isDone} />
            <span className={nameClass(isCurrent, isDone)}>{name}</span>
          </li>
        );
      })}
    </ol>
  );
}
