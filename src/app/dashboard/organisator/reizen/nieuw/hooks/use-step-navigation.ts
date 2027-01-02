import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { firstProblem, WIZARD_STEPS } from '../domain/step-problem';
import { resolveTripDateError } from '../trip-date-error';

import type { WizardStep } from '../domain/step-problem';
import type { TripWizard } from './use-trip-wizard';

/** Going through the steps: a step with a problem says what is missing and stays open. */
export function useStepNavigation(wizard: TripWizard, step: WizardStep) {
  const translate = useTranslations('trips.create.problems');
  const translateRefusals = useTranslations('trips.refusals');
  const [error, setError] = useState<string | null>(null);
  const index = WIZARD_STEPS.indexOf(step);

  const show = (view: TripWizard['view']) => {
    setError(null);
    wizard.show(view);
    window.scrollTo?.({ top: 0 });
  };

  /** True when everything up to this step is filled in. */
  const check = (): boolean => {
    const found = firstProblem({ trip: wizard.trip, mode: wizard.mode }, step);
    const dateError = resolveTripDateError(wizard.trip.end_date, new Date(), translateRefusals);
    if (!found && !dateError) {
      setError(null);
      return true;
    }
    const faulty = found?.step ?? WIZARD_STEPS[0];
    if (faulty !== step) {
      show(faulty);
    }
    setError(found ? translate(found.problem) : dateError);
    return false;
  };

  const goNext = () => {
    if (check()) {
      show(WIZARD_STEPS[index + 1] ?? step);
    }
  };
  const goBack = () => show(WIZARD_STEPS[index - 1] ?? 'start');

  return { error, check, goNext, goBack };
}
