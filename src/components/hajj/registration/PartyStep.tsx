import {
  type PartyCounts,
  totalPersons,
} from '@/lib/services/hajj-registration-form/registration-form-state';
import {
  CARD,
  FIELD_ERROR,
  FIELD_HINT,
  hajjErrorId,
  hajjFieldId,
  STEP_HEADING,
} from '@/lib/utils/hajj-registration-ui';

import ErrorSummary from './ErrorSummary';
import WizardActions from './WizardActions';

import type { HajjWizardController } from '@/hooks/useHajjWizard';
import type { HajjWizardConfig } from '@/lib/services/hajj-registration-form/wizard-config';
import type { HajjPersonType } from '@/lib/validations/hajj-registration.schema';
import type { RefObject } from 'react';

const GROUPS: Array<{ type: HajjPersonType; label: string; hint: string; one: string }> = [
  { type: 'adult', label: 'Volwassenen', hint: '18 jaar en ouder', one: 'volwassene' },
  { type: 'child', label: 'Kinderen', hint: '2 tot en met 17 jaar', one: 'kind' },
  { type: 'baby', label: 'Baby’s', hint: 'Jonger dan 2 jaar', one: 'baby' },
];

const COUNTER_BUTTON =
  'inline-flex h-12 w-12 items-center justify-center rounded-full border border-[var(--hajj-line)] bg-white text-2xl text-[var(--hajj-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hajj-ink)] disabled:opacity-40';

interface CounterProps {
  group: (typeof GROUPS)[number];
  counts: PartyCounts;
  maxPersons: number;
  onChange: (counts: PartyCounts) => void;
}

function Counter({ group, counts, maxPersons, onChange }: CounterProps) {
  const value = counts[group.type];
  const minimum = group.type === 'adult' ? 1 : 0;
  const isFull = totalPersons(counts) >= maxPersons;
  const id = hajjFieldId(`counts.${group.type}`);
  const change = (delta: number) => onChange({ ...counts, [group.type]: value + delta });
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[var(--hajj-line)] py-4 last:border-b-0">
      <div>
        <p id={`${id}-label`} className="text-lg font-medium text-[var(--hajj-ink)]">
          {group.label}
        </p>
        <p className={FIELD_HINT}>{group.hint}</p>
      </div>
      <div className="flex items-center gap-3" role="group" aria-labelledby={`${id}-label`}>
        <button
          type="button"
          className={COUNTER_BUTTON}
          onClick={() => change(-1)}
          disabled={value <= minimum}
          aria-label={`Eén ${group.one} minder`}
        >
          −
        </button>
        <output
          id={id}
          aria-live="polite"
          className="w-8 text-center text-xl font-bold text-[var(--hajj-ink)]"
        >
          {value}
        </output>
        <button
          type="button"
          className={COUNTER_BUTTON}
          onClick={() => change(1)}
          disabled={isFull}
          aria-label={`Eén ${group.one} meer`}
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function PartyStep({
  controller,
  config,
  headingRef,
}: {
  controller: HajjWizardController;
  config: HajjWizardConfig;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const { form, errors } = controller;
  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        controller.goNext();
      }}
      className="flex flex-col gap-6"
    >
      <h2 ref={headingRef} tabIndex={-1} className={STEP_HEADING}>
        Wie gaan er mee?
      </h2>
      <p className="text-base leading-relaxed">
        Meld in één keer iedereen aan die met u meegaat. U kunt met maximaal {config.maxPersons}{' '}
        personen aanmelden. U bent zelf de hoofdaanmelder.
      </p>
      <ErrorSummary errors={errors} />
      <div className={CARD}>
        {GROUPS.map((group) => (
          <Counter
            key={group.type}
            group={group}
            counts={form.counts}
            maxPersons={config.maxPersons}
            onChange={controller.setCounts}
          />
        ))}
        {errors.counts && (
          <p id={hajjErrorId('counts')} className={FIELD_ERROR}>
            {errors.counts}
          </p>
        )}
      </div>
      <WizardActions nextLabel="Volgende: hoofdaanmelder" />
    </form>
  );
}
