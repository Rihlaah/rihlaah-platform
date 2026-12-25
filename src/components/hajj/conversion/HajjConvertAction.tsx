'use client';

import { useTranslations } from 'next-intl';

import { canConvertRegistration } from '@/lib/services/hajj-dashboard/registration-status';
import StandardModal from '@/components/modals/StandardModal';
import { useHajjConversion } from '@/hooks/useHajjConversion';

import HajjConversionCheck from './HajjConversionCheck';
import HajjConversionOutcome from './HajjConversionOutcome';

import type { HajjConversionState } from '@/hooks/useHajjConversion';
import type { HajjRegistrationStatus } from '@/lib/services/hajj-dashboard/registration-status';

function ConversionBody({
  state,
  onConvert,
}: {
  state: HajjConversionState;
  onConvert: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.conversion');
  if (state.step === 'check') {
    const { preview, converting, error } = state;
    return (
      <HajjConversionCheck
        preview={preview}
        converting={converting}
        error={error}
        onConvert={onConvert}
      />
    );
  }
  if (state.step === 'done') {
    return <HajjConversionOutcome result={state.result} />;
  }
  if (state.step === 'failed') {
    return (
      <p role="alert" className="text-sm font-medium text-red-700">
        {translate('checkFailed')}
      </p>
    );
  }
  return <p role="status">{translate('checking')}</p>;
}

interface HajjConvertActionProps {
  registrationId: string;
  status: HajjRegistrationStatus;
}

/**
 * Card #772: the button and its dialog. The dialog stays when the status changes, so the result of
 * the conversion can be read.
 */
export default function HajjConvertAction({ registrationId, status }: HajjConvertActionProps) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const { state, open, convert, close } = useHajjConversion(registrationId);
  const converting = state.step === 'check' && state.converting;
  return (
    <>
      {canConvertRegistration(status) && (
        <button
          type="button"
          onClick={() => void open()}
          className="self-start rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          {translate('button')}
        </button>
      )}
      <StandardModal
        isOpen={state.step !== 'closed'}
        title={translate('title')}
        onClose={converting ? () => undefined : close}
        closeButtonText={translate(state.step === 'done' ? 'close' : 'cancel')}
        showCloseButton={!converting}
        showCloseX={false}
        maxWidth="lg"
      >
        <ConversionBody state={state} onConvert={() => void convert()} />
      </StandardModal>
    </>
  );
}
