'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import {
  type HajjStatusAction,
  requestStepFor,
  statusActionsFor,
} from '@/lib/services/hajj-dashboard/registration-status';
import { statusReasonKeyOf } from '@/lib/services/hajj-dashboard/status-reason';
import { buildHajjTripHref } from '@/lib/utils/hajj-dashboard-paths';
import HajjConvertAction from '@/components/hajj/conversion/HajjConvertAction';
import HajjStatusBadge from '@/components/hajj/dashboard/HajjStatusBadge';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';
import { useHajjRegistrationStatus } from '@/hooks/useHajjRegistrationStatus';

import HajjStatusReasonDialog from './HajjStatusReasonDialog';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const BUTTON_CLASS =
  'rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50';

/** The buttons of the status and the dialog that confirms one. */
function StatusActions({ registration }: { registration: HajjRegistrationDetail }) {
  const translate = useTranslations('hajj.dashboard.actions');
  const [action, setAction] = useState<HajjStatusAction | null>(null);
  const { apply, sending, error, clearError } = useHajjRegistrationStatus(registration.id);
  const confirm = async (chosen: HajjStatusAction, reason: string) => {
    if (await apply(chosen, reason)) {
      setAction(null);
    }
  };
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {statusActionsFor(registration.status).map((offered) => (
          <button
            key={offered}
            type="button"
            className={BUTTON_CLASS}
            onClick={() => {
              clearError();
              setAction(offered);
            }}
          >
            {translate(offered)}
          </button>
        ))}
      </div>
      {action && (
        <HajjStatusReasonDialog
          title={translate(`dialogTitle.${action}`)}
          requiresReason={action !== 'reopen'}
          sending={sending}
          error={error}
          onConfirm={(reason) => void confirm(action, reason)}
          onClose={() => setAction(null)}
        />
      )}
    </>
  );
}

function ConvertedNotice({ tripId }: { tripId: string | null }) {
  const translate = useTranslations('hajj.dashboard.actions');
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-gray-700">{translate('converted')}</p>
      {tripId && (
        <Link
          href={buildHajjTripHref(tripId)}
          className="text-sm font-medium text-gray-900 underline"
        >
          {translate('toTrip')}
        </Link>
      )}
    </div>
  );
}

function StatusReason({ reason }: { reason: string }) {
  const translate = useTranslations('hajj.dashboard.reason');
  const key = statusReasonKeyOf(reason);
  return (
    <p className="text-sm break-words text-gray-700" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
      {key ? translate(key) : reason}
    </p>
  );
}

/** Card #770: where the registration stands and what the organiser can do with it. */
export default function HajjStatusPanel({
  registration,
}: {
  registration: HajjRegistrationDetail;
}) {
  const translate = useTranslations('hajj.dashboard.actions');
  const requestStep = requestStepFor(registration.status);
  const askedAt = {
    package_check: registration.packageCheckRequestedAt,
    details: registration.detailsRequestedAt,
  };
  return (
    <section
      aria-labelledby="hajj-status"
      className="flex flex-col gap-3 rounded-lg bg-white p-6 shadow"
    >
      <h2 id="hajj-status" className="text-xl font-semibold text-gray-900">
        {translate('title')}
      </h2>
      <div>
        <HajjStatusBadge status={registration.status} />
      </div>
      {registration.statusReason && <StatusReason reason={registration.statusReason} />}
      <HajjConvertAction registrationId={registration.id} status={registration.status} />
      {requestStep && (
        <HajjSendLinkButton
          key={requestStep}
          registrationId={registration.id}
          step={requestStep}
          again={askedAt[requestStep] !== null}
        />
      )}
      {registration.status === 'converted' ? (
        <ConvertedNotice tripId={registration.tripId} />
      ) : (
        <StatusActions registration={registration} />
      )}
    </section>
  );
}
