'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { personName } from '@/lib/services/hajj-conversion/conversion-mappers';
import { listProgressOf } from '@/lib/services/hajj-dashboard/list-progress';
import {
  canConvertRegistration,
  canEditRegistration,
  type HajjStatusAction,
  statusActionsFor,
} from '@/lib/services/hajj-dashboard/registration-status';
import { statusReasonKeyOf } from '@/lib/services/hajj-dashboard/status-reason';
import { HAJJ_EDIT_HEADING_ID } from '@/lib/utils/hajj-dashboard-paths';
import HajjConversionDialog from '@/components/hajj/conversion/HajjConversionDialog';
import HajjStatusBadge from '@/components/hajj/dashboard/HajjStatusBadge';
import { useHajjConversion } from '@/hooks/useHajjConversion';
import { useHajjRegistrationStatus } from '@/hooks/useHajjRegistrationStatus';

import HajjMoreActions, { type HajjMenuAction } from './HajjMoreActions';
import HajjNextStep from './HajjNextStep';
import HajjStatusReasonDialog from './HajjStatusReasonDialog';
import HajjStepBar from './HajjStepBar';
import HajjStepFacts from './HajjStepFacts';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface RegistrationProps {
  registration: HajjRegistrationDetail;
}

/** The actions beside the next step: that one has the button of the card. */
function menuActionsOf({ status, detailsState }: HajjRegistrationDetail): HajjMenuAction[] {
  const offered = statusActionsFor(status);
  const has = (action: HajjStatusAction) => offered.includes(action);
  const candidates: [HajjMenuAction, boolean][] = [
    ['no_package', has('no_package')],
    ['reopen', has('reopen') && status !== 'cancelled'],
    ['edit', canEditRegistration(status)],
    // Not complete yet: its dialog says what still stops the conversion.
    ['convert', canConvertRegistration(status) && detailsState !== 'complete'],
    ['cancel', has('cancel')],
  ];
  return candidates.filter(([, isOffered]) => isOffered).map(([action]) => action);
}

function StatusReason({ reason }: { reason: string }) {
  const translate = useTranslations('hajj.dashboard.reason');
  const key = statusReasonKeyOf(reason);
  return (
    <p className="mt-1 text-sm break-words text-gray-700" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
      {key ? translate(key) : reason}
    </p>
  );
}

function Heading({ registration }: RegistrationProps) {
  const translate = useTranslations('hajj.dashboard.next');
  const { registrationNumber, status, statusReason, persons, contact } = registration;
  const main = persons.find((person) => person.isMainApplicant) ?? contact;
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-title text-3xl font-bold tracking-tight break-words">
          <bdi>{registrationNumber}</bdi>
        </h1>
        <HajjStatusBadge
          status={status}
          packageCheckRequestedAt={registration.packageCheckRequestedAt}
        />
      </div>
      <p className="mt-1 text-lg text-gray-600" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
        {translate('subtitle', {
          season: registration.season.name,
          name: personName(main.firstName, main.lastName),
          count: registration.travellerCount,
        })}
      </p>
      {statusReason && <StatusReason reason={statusReason} />}
    </div>
  );
}

/** Confirms "geen pakket", "annuleren" or "heropenen"; stays open with the reason of a refusal. */
function StatusDialog({
  registrationId,
  action,
  onClose,
}: {
  registrationId: string;
  action: HajjStatusAction;
  onClose: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.actions');
  const { apply, sending, error } = useHajjRegistrationStatus(registrationId);
  return (
    <HajjStatusReasonDialog
      title={translate(`dialogTitle.${action}`)}
      requiresReason={action !== 'reopen'}
      sending={sending}
      error={error}
      onConfirm={(reason) => {
        void apply(action, reason).then((isApplied) => isApplied && onClose());
      }}
      onClose={onClose}
    />
  );
}

function goToEditor(): void {
  const heading = document.getElementById(HAJJ_EDIT_HEADING_ID);
  heading?.scrollIntoView?.({ behavior: 'smooth' });
  heading?.focus({ preventScroll: true });
}

/** Cards #770 and #764: where the registration stands and what the organiser does next. */
export default function HajjStatusPanel({ registration }: RegistrationProps) {
  const [action, setAction] = useState<HajjStatusAction | null>(null);
  const conversion = useHajjConversion(registration.id);
  const progress = listProgressOf(registration);
  const menu = menuActionsOf(registration);
  const choose = (chosen: HajjMenuAction) => {
    if (chosen === 'edit') {
      goToEditor();
    } else if (chosen === 'convert') {
      void conversion.open();
    } else {
      setAction(chosen);
    }
  };
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Heading registration={registration} />
        {menu.length > 0 && <HajjMoreActions actions={menu} onChoose={choose} />}
      </div>
      <section className="flex flex-col gap-8 rounded-2xl bg-white p-6 shadow-sm sm:p-9">
        <HajjStepBar done={progress.done} isClosed={progress.tone === 'closed'} />
        <HajjStepFacts registration={registration} />
        <HajjNextStep registration={registration} line={progress.line} onChoose={choose} />
      </section>
      {action && (
        <StatusDialog
          registrationId={registration.id}
          action={action}
          onClose={() => setAction(null)}
        />
      )}
      <HajjConversionDialog
        registrationId={registration.id}
        state={conversion.state}
        onConvert={() => void conversion.convert()}
        onClose={conversion.close}
      />
    </>
  );
}
