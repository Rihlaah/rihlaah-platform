'use client';

import { useTranslations } from 'next-intl';

import StandardModal from '@/components/modals/StandardModal';
import { useHajjBulkConversion } from '@/hooks/useHajjBulkConversion';

import HajjBulkConversionBody from './HajjBulkConversionBody';

interface HajjBulkConvertProps {
  selectedIds: string[];
  onFinished: () => void;
}

/**
 * Card #772: the button of the list and its dialog. The dialog stays when the selection empties, so
 * the result can be read; it cannot be closed while it converts.
 */
export default function HajjBulkConvert({ selectedIds, onFinished }: HajjBulkConvertProps) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const { state, ask, convert, close } = useHajjBulkConversion(onFinished);
  const converting = state.step === 'converting';
  return (
    <>
      {selectedIds.length > 0 && (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => ask(selectedIds)}
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
          >
            {translate('bulkButton', { count: selectedIds.length })}
          </button>
        </div>
      )}
      <StandardModal
        isOpen={state.step !== 'closed'}
        title={translate('bulkTitle')}
        onClose={converting ? () => undefined : close}
        closeButtonText={translate(state.step === 'done' ? 'close' : 'cancel')}
        showCloseButton={!converting}
        showCloseX={false}
        maxWidth="lg"
      >
        <HajjBulkConversionBody state={state} onConvert={() => void convert()} />
      </StandardModal>
    </>
  );
}
