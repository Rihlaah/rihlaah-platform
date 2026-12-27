'use client';

import { useTranslations } from 'next-intl';

import { ArrowRight } from 'lucide-react';

import HajjDialog, { DIALOG_CANCEL } from '@/components/hajj/dialog/HajjDialog';

import HajjConversionCheck from './HajjConversionCheck';
import HajjConversionMissing from './HajjConversionMissing';
import HajjConversionOutcome from './HajjConversionOutcome';

import type { HajjConversionState } from '@/hooks/useHajjConversion';

interface HajjConversionDialogProps {
  registrationId: string;
  state: HajjConversionState;
  onConvert: () => void;
  onClose: () => void;
}

/** Before the check is there, or when it could not be done. */
function Checking({ hasFailed, onClose }: { hasFailed: boolean; onClose: () => void }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  return (
    <HajjDialog
      icon={ArrowRight}
      title={translate('title')}
      onClose={onClose}
      footer={
        <button type="button" className={DIALOG_CANCEL} onClick={onClose}>
          {translate('close')}
        </button>
      }
    >
      <p
        role={hasFailed ? 'alert' : 'status'}
        className={hasFailed ? 'font-medium text-red-700' : 'text-gray-700'}
      >
        {translate(hasFailed ? 'checkFailed' : 'checking')}
      </p>
    </HajjDialog>
  );
}

/** Cards #772 and #764: "Omzetten naar reis", by step. */
export default function HajjConversionDialog(props: HajjConversionDialogProps) {
  const { registrationId, state, onConvert, onClose } = props;
  switch (state.step) {
    case 'closed':
      return null;
    case 'done':
      return <HajjConversionOutcome result={state.result} onClose={onClose} />;
    case 'check':
      return state.preview.missing.length > 0 ? (
        <HajjConversionMissing
          registrationId={registrationId}
          preview={state.preview}
          onClose={onClose}
        />
      ) : (
        <HajjConversionCheck {...state} onConvert={onConvert} onClose={onClose} />
      );
    default:
      return <Checking hasFailed={state.step === 'failed'} onClose={onClose} />;
  }
}
