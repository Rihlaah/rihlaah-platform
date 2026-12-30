'use client';

import { type FormEvent, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { isFilled } from '@/lib/services/hajj-potentials/potential-fields';
import {
  changeOfInput,
  type HajjPotentialInput,
  potentialInputsOf,
  valueOfInput,
} from '@/lib/services/hajj-potentials/potential-form';

import HajjPotentialFieldInput from './HajjPotentialFieldInput';

import type { HajjPotentialEdits } from '@/hooks/useHajjPotentialEdits';
import type { HajjPotentialMove } from '@/hooks/useHajjPotentialMove';
import type { HajjPotentialDetail } from '@/lib/services/hajj-potentials/potential-types';

interface HajjPotentialFormProps {
  potential: HajjPotentialDetail;
  edits: HajjPotentialEdits;
  move: HajjPotentialMove;
}

/** The customer's own value, when the saved correction says something else. */
function otherTypedValue(potential: HajjPotentialDetail, field: HajjPotentialInput) {
  const typed = valueOfInput(potential.typed, field);
  const corrected = valueOfInput(potential.corrections, field);
  return corrected !== undefined && isFilled(typed) && typed !== corrected ? typed : undefined;
}

function useFocusOnRefusal(refusal: HajjPotentialMove['refusal']) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (refusal) {
      form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    }
  }, [refusal]);
  return form;
}

function SaveLine({ edits }: { edits: HajjPotentialEdits }) {
  const translate = useTranslations('hajj.dashboard.potentials.detail');
  const isSaving = edits.state === 'saving';
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="submit"
        disabled={!edits.isDirty || isSaving}
        className="text-on-brand rounded-lg bg-yellow-400 px-5 py-2.5 font-medium hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isSaving ? translate('saving') : translate('save')}
      </button>
      <p role="status" className="text-sm font-medium text-green-700">
        {edits.state === 'saved' && translate('saved')}
      </p>
      {edits.state === 'failed' && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {translate('saveFailed')}
        </p>
      )}
    </div>
  );
}

/** Card #860: everything of the season's form, savable while it is still incomplete. */
export default function HajjPotentialForm({ potential, edits, move }: HajjPotentialFormProps) {
  const translate = useTranslations('hajj.dashboard.potentials.detail');
  const form = useFocusOnRefusal(move.refusal);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void edits.save();
  };
  return (
    <section aria-labelledby="hajj-potential-details" className="rounded-lg bg-white p-6 shadow">
      <h2 id="hajj-potential-details" className="mb-4 text-xl font-semibold text-gray-900">
        {translate('details')}
      </h2>
      <form ref={form} noValidate onSubmit={submit} className="flex flex-col gap-5">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          {potentialInputsOf(potential.season, edits.values).map((field) => (
            <HajjPotentialFieldInput
              key={field.path}
              field={field}
              value={valueOfInput(edits.values, field)}
              typed={otherTypedValue(potential, field)}
              error={move.problemOf(field.path)}
              onChange={(raw) => edits.change(changeOfInput(edits.values, field, raw))}
            />
          ))}
        </div>
        <SaveLine edits={edits} />
      </form>
    </section>
  );
}
