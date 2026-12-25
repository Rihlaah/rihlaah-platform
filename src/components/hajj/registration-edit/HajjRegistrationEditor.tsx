'use client';

import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { canEditRegistration } from '@/lib/services/hajj-dashboard/registration-status';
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

function SaveBar({ outcome }: { outcome: HajjEditOutcome }) {
  const translate = useTranslations('hajj.dashboard.edit');
  return (
    <div className="flex flex-col items-start gap-2">
      {outcome.state === 'failed' && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {outcome.message}
        </p>
      )}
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

/**
 * Card #770: everything of a registration except its documents, saved in one go. Read-only once the
 * registration is converted.
 */
export default function HajjRegistrationEditor({
  registration,
}: {
  registration: HajjRegistrationDetail;
}) {
  const translate = useTranslations('hajj.dashboard.edit');
  const { values, change, save, outcome } = useHajjRegistrationEdit(registration);
  const packages = useHajjPackages(registration.season.id).data?.packages ?? [];
  const roomTypeOptions = useRoomTypeOptions(packages, values.packageId);
  const refusals = useRefusals(outcome);
  const readOnly = !canEditRegistration(registration.status);
  return (
    <section
      aria-labelledby="hajj-edit"
      className="rounded-lg bg-white p-6 shadow"
      {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
    >
      <h2 id="hajj-edit" className="mb-4 text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      <FieldRefusalsContext.Provider value={refusals}>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <fieldset
            disabled={readOnly || outcome.state === 'saving'}
            className="flex min-w-0 flex-col gap-4"
          >
            <HajjContactSections values={values} onChange={change} />
            <HajjPackageSection values={values} packages={packages} onChange={change} />
            <HajjTravellerList
              values={values}
              maxPersons={registration.season.maxPersons}
              readOnly={readOnly}
              roomTypeOptions={roomTypeOptions}
              onChange={change}
            />
            {!readOnly && <SaveBar outcome={outcome} />}
          </fieldset>
        </form>
      </FieldRefusalsContext.Provider>
    </section>
  );
}
