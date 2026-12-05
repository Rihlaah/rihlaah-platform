import type { HajjWizardStep } from '@/lib/services/hajj-registration-form/registration-form-state';

const STEP_LABELS: Record<HajjWizardStep, string> = {
  1: 'Wie gaan er mee?',
  2: 'Hoofdaanmelder',
  3: 'Reizigers',
  4: 'Controleren en versturen',
};

/** The four steps; the current one is marked with aria-current. Compact line on phones. */
export default function WizardProgress({ step }: { step: HajjWizardStep }) {
  const steps = Object.entries(STEP_LABELS) as Array<[string, string]>;
  return (
    <nav aria-label="Voortgang van de aanmelding">
      <p className="text-sm font-medium text-[var(--hajj-muted)] sm:hidden" aria-hidden="true">
        Stap {step} van 4 · {STEP_LABELS[step]}
      </p>
      <ol className="sr-only grid-cols-4 gap-2 sm:not-sr-only sm:grid">
        {steps.map(([number, label]) => {
          const value = Number(number);
          const isCurrent = value === step;
          const isDone = value < step;
          return (
            <li
              key={number}
              aria-current={isCurrent ? 'step' : undefined}
              className={`border-t-4 pt-2 text-sm ${
                isCurrent || isDone
                  ? 'border-[var(--hajj-ink)] text-[var(--hajj-ink)]'
                  : 'border-[var(--hajj-line)] text-[var(--hajj-muted)]'
              } ${isCurrent ? 'font-bold' : ''}`}
            >
              <span className="block">Stap {number}</span>
              {label}
              {isDone && <span className="sr-only"> (klaar)</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
