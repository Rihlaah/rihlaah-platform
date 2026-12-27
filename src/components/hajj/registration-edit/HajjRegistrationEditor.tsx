'use client';

import { type ReactNode, useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { quotesDocumentNumber } from '@/lib/observability/posthog/posthog-mask';
import { canEditRegistration } from '@/lib/services/hajj-dashboard/registration-status';
import { HAJJ_EDIT_HEADING_ID } from '@/lib/utils/hajj-dashboard-paths';
import { useHajjPackages } from '@/hooks/queries/useHajjPackages';
import { type HajjEditOutcome, useHajjRegistrationEdit } from '@/hooks/useHajjRegistrationEdit';

import { type FieldRefusals, FieldRefusalsContext } from './EditFields';
import HajjContactSections from './HajjContactSections';
import HajjPackageSection, { useRoomTypeOptions } from './HajjPackageSection';
import HajjTravellerList from './HajjTravellerList';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

function useRefusals(outcome: HajjEditOutcome): FieldRefusals {
  const translate = useTranslations('hajj.dashboard.edit');
  if (outcome.state !== 'failed') {
    return { fields: [], message: '' };
  }
  const message = outcome.code === 'INVALID_PAYLOAD' ? translate('invalidField') : outcome.message;
  return { fields: outcome.fields, message };
}

/** Card #764: brings the first refused field into view. */
function useFocusOnRefusal(refusals: FieldRefusals) {
  const form = useRef<HTMLFormElement>(null);
  const refused = refusals.fields.join();
  useEffect(() => {
    if (refused) {
      form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
    }
  }, [refused]);
  return form;
}

function SaveFailure({
  outcome,
  onReload,
}: {
  outcome: HajjEditOutcome;
  onReload: () => Promise<void>;
}) {
  const translate = useTranslations('hajj.dashboard.edit');
  if (outcome.state !== 'failed') {
    return null;
  }
  return (
    <>
      <p
        role="alert"
        className="text-sm font-medium text-red-700"
        data-ph-mask={quotesDocumentNumber(outcome.message) || undefined}
      >
        {outcome.message}
      </p>
      {outcome.code === 'CHANGED_BY_CUSTOMER' && (
        <button
          type="button"
          onClick={() => void onReload()}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
        >
          {translate('reload')}
        </button>
      )}
    </>
  );
}

function SaveBar({
  outcome,
  onReload,
}: {
  outcome: HajjEditOutcome;
  onReload: () => Promise<void>;
}) {
  const translate = useTranslations('hajj.dashboard.edit');
  return (
    <div className="flex flex-col items-start gap-2">
      <SaveFailure outcome={outcome} onReload={onReload} />
      {outcome.state === 'saved' && (
        <p role="status" className="text-sm font-medium text-green-700">
          {translate('saved')}
        </p>
      )}
      <button
        type="submit"
        className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-60"
      >
        {translate(outcome.state === 'saving' ? 'saving' : 'save')}
      </button>
    </div>
  );
}

interface EditorFormProps {
  children: ReactNode;
  refusals: FieldRefusals;
  onSave: () => Promise<void>;
}

function EditorForm({ children, refusals, onSave }: EditorFormProps) {
  const form = useFocusOnRefusal(refusals);
  return (
    <FieldRefusalsContext.Provider value={refusals}>
      <form
        ref={form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void onSave();
        }}
      >
        {children}
      </form>
    </FieldRefusalsContext.Provider>
  );
}

function EditorHeading() {
  const translate = useTranslations('hajj.dashboard.edit');
  return (
    <h2
      id={HAJJ_EDIT_HEADING_ID}
      tabIndex={-1}
      className="mb-4 text-xl font-semibold text-gray-900 outline-none"
    >
      {translate('title')}
    </h2>
  );
}

const offTripIdsOf = ({ persons }: HajjRegistrationDetail) =>
  persons.filter((person) => person.isOffTrip).map(({ id }) => id);

/**
 * Card #770: everything of a registration except its documents, saved in one go. Read-only once the
 * registration is converted.
 */
export default function HajjRegistrationEditor({
  registration,
}: {
  registration: HajjRegistrationDetail;
}) {
  const { values, change, save, reload, outcome } = useHajjRegistrationEdit(registration);
  const packages = useHajjPackages(registration.season.id).data?.packages ?? [];
  const roomTypes = useRoomTypeOptions(packages, values);
  const refusals = useRefusals(outcome);
  const readOnly = !canEditRegistration(registration.status);
  const shared = { values, maxPersons: registration.season.maxPersons, onChange: change };
  return (
    <section aria-labelledby={HAJJ_EDIT_HEADING_ID} className="rounded-lg bg-white p-6 shadow">
      <EditorHeading />
      <EditorForm refusals={refusals} onSave={save}>
        <fieldset
          disabled={readOnly || outcome.state === 'saving'}
          className="flex min-w-0 flex-col gap-4"
        >
          <HajjContactSections values={values} onChange={change} />
          <HajjPackageSection
            {...shared}
            packages={packages}
            roomTypeOptions={roomTypes.registration}
          />
          <HajjTravellerList
            {...shared}
            readOnly={readOnly}
            offTripIds={offTripIdsOf(registration)}
            roomTypeOptions={roomTypes.person}
          />
          {!readOnly && <SaveBar outcome={outcome} onReload={reload} />}
        </fieldset>
      </EditorForm>
    </section>
  );
}
