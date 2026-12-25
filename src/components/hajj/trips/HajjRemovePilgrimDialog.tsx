'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import StandardModal from '@/components/modals/StandardModal';
import { useHajjTravellerRemoval } from '@/hooks/useHajjTravellerRemoval';

import type { HajjTravellerState } from '@/hooks/useHajjTraveller';
import type { HajjRemovalReason } from '@/lib/services/hajj-conversion/conversion-types';

// Card #773: removing a traveller of a converted registration. The last one of the registration
// needs a reason, which decides what happens to the registration.

const REASONS: readonly HajjRemovalReason[] = ['wrong_trip', 'dropped_out'];

interface ReasonChoiceProps {
  legend: string;
  chosen: HajjRemovalReason | null;
  onChoose: (reason: HajjRemovalReason) => void;
}

function ReasonChoice({ legend, chosen, onChoose }: ReasonChoiceProps) {
  const translate = useTranslations('hajj.dashboard.removal');
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-gray-800">{legend}</legend>
      {REASONS.map((reason) => (
        <label key={reason} className="flex items-start gap-2 text-sm text-gray-800">
          <input
            type="radio"
            name="hajj-removal-reason"
            className="mt-1 accent-gray-900"
            checked={chosen === reason}
            onChange={() => onChoose(reason)}
          />
          {translate(`reason.${reason}`)}
        </label>
      ))}
    </fieldset>
  );
}

function Buttons({
  disabled,
  sending,
  onCancel,
  onConfirm,
}: {
  disabled: boolean;
  sending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.removal');
  return (
    <div className="flex justify-center gap-3">
      <button
        type="button"
        onClick={onCancel}
        disabled={sending}
        className="min-w-[140px] rounded-lg border border-gray-300 px-4 py-2 font-medium text-gray-800 hover:bg-gray-50 disabled:opacity-50"
      >
        {translate('cancel')}
      </button>
      <button
        type="button"
        onClick={onConfirm}
        disabled={disabled}
        className="min-w-[140px] rounded-lg bg-red-700 px-4 py-2 font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate(sending ? 'removing' : 'confirm')}
      </button>
    </div>
  );
}

interface QuestionProps {
  kind: Exclude<HajjTravellerState['kind'], 'normal'>;
  name: string;
  needsReason: boolean;
  reason: HajjRemovalReason | null;
  onChoose: (reason: HajjRemovalReason) => void;
}

/** What the dialog asks, by what is known about the traveller. */
function Question({ kind, name, needsReason, reason, onChoose }: QuestionProps) {
  const translate = useTranslations('hajj.dashboard.removal');
  if (kind === 'checking') {
    return <p role="status">{translate('checking')}</p>;
  }
  if (kind === 'failed') {
    return null;
  }
  if (!needsReason) {
    return <p>{translate('message', { name })}</p>;
  }
  return (
    <ReasonChoice
      legend={translate('lastTraveller', { name })}
      chosen={reason}
      onChoose={onChoose}
    />
  );
}

interface RemovalProps {
  tripId: string;
  pilgrim: { id: string; name: string };
  traveller: Exclude<HajjTravellerState, { kind: 'normal' }>;
  onClose: () => void;
  onRemoved: () => unknown;
}

function Removal({ tripId, pilgrim, traveller, onClose, onRemoved }: RemovalProps) {
  const translate = useTranslations('hajj.dashboard.removal');
  const [reason, setReason] = useState<HajjRemovalReason | null>(null);
  const { remove, sending, error, reasonAsked } = useHajjTravellerRemoval({
    tripId,
    pilgrimId: pilgrim.id,
    onRemoved,
    onClose,
  });
  const needsReason = reasonAsked || (traveller.kind === 'hajj' && traveller.lastTraveller);
  const shownError = traveller.kind === 'failed' ? translate('checkFailed') : error;
  return (
    <div className="flex flex-col gap-4 text-start" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
      <Question
        kind={traveller.kind}
        name={pilgrim.name}
        needsReason={needsReason}
        reason={reason}
        onChoose={setReason}
      />
      {shownError && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {shownError}
        </p>
      )}
      <Buttons
        disabled={traveller.kind !== 'hajj' || sending || (needsReason && !reason)}
        sending={sending}
        onCancel={onClose}
        onConfirm={() => void remove(needsReason ? reason : null)}
      />
    </div>
  );
}

interface HajjRemovePilgrimDialogProps {
  tripId: string;
  /** Who is being removed; null while nobody is. */
  pilgrim: { id: string; name: string } | null;
  traveller: HajjTravellerState;
  onClose: () => void;
  onRemoved: () => unknown;
}

/** Shows nothing when the normal removal dialog applies. */
export default function HajjRemovePilgrimDialog(props: HajjRemovePilgrimDialogProps) {
  const { pilgrim, traveller, onClose } = props;
  const translate = useTranslations('hajj.dashboard.removal');
  if (!pilgrim || traveller.kind === 'normal') {
    return null;
  }
  return (
    <StandardModal
      isOpen
      title={translate('title')}
      onClose={onClose}
      showCloseButton={false}
      showCloseX={false}
      maxWidth="lg"
    >
      <Removal {...props} key={pilgrim.id} pilgrim={pilgrim} traveller={traveller} />
    </StandardModal>
  );
}
