'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { type HajjProgressLine } from '@/lib/services/hajj-dashboard/list-progress';
import { missingKeyOf } from '@/lib/services/hajj-dashboard/missing-labels';
import { requestStepFor } from '@/lib/services/hajj-dashboard/registration-status';
import { buildHajjTripHref } from '@/lib/utils/hajj-dashboard-paths';
import { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import HajjSendLinkButton from '@/components/hajj/package-request/HajjSendLinkButton';

import type { HajjMenuAction } from './HajjMoreActions';
import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjNextStepProps {
  registration: HajjRegistrationDetail;
  line: HajjProgressLine;
  onChoose: (action: HajjMenuAction) => void;
}

function RequestButton({ registration }: Pick<HajjNextStepProps, 'registration'>) {
  const { id, status, detailsState } = registration;
  const step = requestStepFor(status);
  if (!step) {
    return null;
  }
  const askedAt =
    step === 'details' ? registration.detailsRequestedAt : registration.packageCheckRequestedAt;
  const asked = askedAt ? 'again' : 'button';
  return (
    <HajjSendLinkButton
      key={step}
      registrationId={id}
      step={step}
      variant={detailsState === 'submitted' ? 'missing' : asked}
    />
  );
}

/** The one yellow button of the step. */
function PrimaryAction({ registration, line, onChoose }: HajjNextStepProps) {
  const translate = useTranslations('hajj.dashboard');
  const actionButton = (action: 'convert' | 'reopen') => (
    <button type="button" className={DIALOG_CONFIRM} onClick={() => onChoose(action)}>
      {translate(`actions.${action}`)}
    </button>
  );
  switch (line) {
    case 'complete':
    case 'completeWithoutTrip':
      return actionButton('convert');
    case 'cancelled':
      return actionButton('reopen');
    case 'converted':
      return (
        registration.tripId && (
          <Link href={buildHajjTripHref(registration.tripId)} className={DIALOG_CONFIRM}>
            {translate('actions.toTrip')}
          </Link>
        )
      );
    default:
      return <RequestButton registration={registration} />;
  }
}

/** What the customer handed in too little: only then it says something. */
function StillMissing({ registration }: Pick<HajjNextStepProps, 'registration'>) {
  const translate = useTranslations('hajj.dashboard');
  const labels = (registration.missing ?? []).map((item) =>
    translate(`missing.${missingKeyOf(item)}`),
  );
  if (registration.detailsState !== 'submitted' || labels.length === 0) {
    return null;
  }
  return (
    <p className="mt-2 text-amber-900">
      <span className="font-medium">{translate('next.missing')}:</span>{' '}
      {[...new Set(labels)].join(', ')}
    </p>
  );
}

/** Card #764: what to do now, in words, with one button. */
export default function HajjNextStep(props: HajjNextStepProps) {
  const { registration, line } = props;
  const translate = useTranslations('hajj.dashboard.next');
  return (
    <div>
      <h2 className="text-xl font-bold text-gray-900">{translate('title')}</h2>
      <p className="mt-1 text-gray-700">
        {translate(`text.${line}`, { trip: registration.packageTripName ?? '' })}
      </p>
      <StillMissing registration={registration} />
      <div className="mt-6 flex">
        <PrimaryAction {...props} />
      </div>
    </div>
  );
}
