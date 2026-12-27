'use client';

import { type Dispatch, useState } from 'react';

import {
  activeOffer,
  fullName,
  mainBookerMustChange,
  remainingPersons,
  type WizardContext,
} from '@/lib/booking-amendment/amendment-wizard-persons';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import AmendmentPersonForm, { type PersonFormValues } from './AmendmentPersonForm';
import { WizardButton } from './WizardControls';

import type { AmendmentText } from '@/lib/booking-amendment/amendment-text';
import type { WizardAction, WizardState } from '@/lib/booking-amendment/amendment-wizard-state';
import type { AmendmentOptionPerson } from '@/lib/services/booking/amendment/amendment-options';

interface StepProps {
  state: WizardState;
  context: WizardContext;
  dispatch: Dispatch<WizardAction>;
}

type OpenForm = { kind: 'add' } | { kind: 'replace'; id: string } | null;

function personStatus(
  state: WizardState,
  person: AmendmentOptionPerson,
  translate: AmendmentText['translate'],
): string | null {
  const replacement = state.replaced[person.booking_pilgrim_id];
  if (state.removed[person.booking_pilgrim_id]) {
    return translate('personsStep.toBeRemoved');
  }
  return replacement
    ? translate('personsStep.toBeReplaced', {
        name: fullName(replacement.first_name, replacement.last_name, translate('unknownName')),
      })
    : null;
}

function PersonRow(props: StepProps & { person: AmendmentOptionPerson; onReplace: () => void }) {
  const { state, person, dispatch } = props;
  const { translate } = useAmendmentText();
  const id = person.booking_pilgrim_id;
  const name = fullName(person.first_name, person.last_name, translate('unknownName'));
  const status = personStatus(state, person, translate);
  const undo = () =>
    dispatch(
      state.removed[id]
        ? { type: 'undoRemove', bookingPilgrimId: id }
        : { type: 'undoReplace', bookingPilgrimId: id },
    );
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-2 py-2"
      data-testid={`amendment-person-${id}`}
    >
      <div>
        <span className="font-medium text-gray-900" data-ph-mask>
          {name}
        </span>
        {person.type === 'main' && (
          <span className="ms-2 rounded bg-gray-100 px-2 py-0.5 text-xs">
            {translate('personsStep.mainBooker')}
          </span>
        )}
        {status && (
          <p className="text-sm text-gray-600" data-ph-mask>
            {status}
          </p>
        )}
      </div>
      <div className="flex gap-3">
        {status ? (
          <UndoButton name={name} onUndo={undo} />
        ) : (
          <ChangeButtons
            name={name}
            onReplace={props.onReplace}
            onRemove={() => dispatch({ type: 'removePerson', bookingPilgrimId: id })}
          />
        )}
      </div>
    </li>
  );
}

function UndoButton({ name, onUndo }: { name: string; onUndo: () => void }) {
  const { translate } = useAmendmentText();
  return (
    <WizardButton
      variant="link"
      onClick={onUndo}
      aria-label={translate('personsStep.undoFor', { name })}
    >
      {translate('personsStep.undo')}
    </WizardButton>
  );
}

function ChangeButtons(props: { name: string; onReplace: () => void; onRemove: () => void }) {
  const { translate } = useAmendmentText();
  const { name } = props;
  return (
    <>
      <WizardButton
        variant="link"
        onClick={props.onReplace}
        aria-label={translate('personsStep.replaceFor', { name })}
      >
        {translate('personsStep.replace')}
      </WizardButton>
      <WizardButton
        variant="danger"
        onClick={props.onRemove}
        aria-label={translate('personsStep.removeFor', { name })}
      >
        {translate('personsStep.remove')}
      </WizardButton>
    </>
  );
}

function AddedRows({ state, dispatch }: Pick<StepProps, 'state' | 'dispatch'>) {
  const { translate } = useAmendmentText();
  return state.added.map((person) => {
    const name = fullName(person.first_name, person.last_name, translate('unknownName'));
    return (
      <li key={person.client_ref} className="flex items-center justify-between py-2">
        <div>
          <span className="font-medium text-gray-900" data-ph-mask>
            {name}
          </span>
          <p className="text-sm text-gray-600">{translate('personsStep.toBeAdded')}</p>
        </div>
        <WizardButton
          variant="danger"
          onClick={() => dispatch({ type: 'removeAdded', clientRef: person.client_ref })}
          aria-label={translate('personsStep.removeFor', { name })}
        >
          {translate('personsStep.remove')}
        </WizardButton>
      </li>
    );
  });
}

function MainBookerChoice({ state, context, dispatch }: StepProps) {
  const { translate } = useAmendmentText();
  if (!mainBookerMustChange(state, context.base)) {
    return null;
  }
  return (
    <fieldset
      className="rounded-lg border border-yellow-300 bg-yellow-50 p-4"
      data-testid="amendment-main-booker"
    >
      <legend className="px-1 font-medium text-gray-900">
        {translate('personsStep.newMainBooker')}
      </legend>
      <p className="mb-2 text-sm text-gray-700">{translate('personsStep.mainBookerNeedsEmail')}</p>
      {remainingPersons(state, context).map((person) => (
        <label key={person.key} className="flex items-center gap-2 py-1">
          <input
            type="radio"
            name="amendment-main-booker"
            value={person.key}
            checked={state.mainBooker === person.key}
            onChange={() => dispatch({ type: 'setMainBooker', key: person.key })}
          />
          <span data-ph-mask>{person.name}</span>
          {!person.email && (
            <span className="text-sm text-gray-500">{translate('personsStep.noEmail')}</span>
          )}
        </label>
      ))}
    </fieldset>
  );
}

function PersonFormFor(props: StepProps & { open: OpenForm; close: () => void }) {
  const { open, dispatch, close } = props;
  const { translate } = useAmendmentText();
  if (!open) {
    return null;
  }
  if (open.kind === 'add') {
    const save = (person: PersonFormValues) => {
      dispatch({ type: 'addPerson', person });
      close();
    };
    const types = activeOffer(props.state, props.context).person_types;
    return (
      <AmendmentPersonForm
        title={translate('personsStep.addPerson')}
        personTypes={types}
        onSave={save}
        onCancel={close}
      />
    );
  }
  const save = ({ person_type_label: _type, ...person }: PersonFormValues) => {
    dispatch({ type: 'replacePerson', bookingPilgrimId: open.id, person });
    close();
  };
  return (
    <AmendmentPersonForm
      title={translate('personsStep.replacePerson')}
      personTypes={null}
      onSave={save}
      onCancel={close}
    />
  );
}

/** Card #646 step 1 — Personen: replace, remove and add persons; a new main booker when needed. */
export default function PersonsStep(props: StepProps) {
  const { translate } = useAmendmentText();
  const [open, setOpen] = useState<OpenForm>(null);
  return (
    <div className="space-y-4" data-testid="amendment-step-persons">
      <ul className="divide-y divide-gray-100">
        {props.context.base.persons.map((person) => (
          <PersonRow
            key={person.booking_pilgrim_id}
            {...props}
            person={person}
            onReplace={() => setOpen({ kind: 'replace', id: person.booking_pilgrim_id })}
          />
        ))}
        <AddedRows state={props.state} dispatch={props.dispatch} />
      </ul>
      <PersonFormFor {...props} open={open} close={() => setOpen(null)} />
      {!open && (
        <WizardButton onClick={() => setOpen({ kind: 'add' })}>
          {translate('personsStep.addPerson')}
        </WizardButton>
      )}
      <MainBookerChoice {...props} />
    </div>
  );
}
