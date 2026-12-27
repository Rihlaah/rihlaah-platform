'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { ArrowRight } from 'lucide-react';

import { canConvertRegistration } from '@/lib/services/hajj-dashboard/registration-status';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import HajjDialogList from '@/components/hajj/dialog/HajjDialogList';
import HajjSkipReasonText from '@/components/hajj/package-request/HajjSkipReasonText';
import { useHajjBulkConversion } from '@/hooks/useHajjBulkConversion';

import HajjBulkConversionResult from './HajjBulkConversionResult';

import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjBulkConvertProps {
  rows: HajjRegistrationListRow[];
  onFinished: () => void;
  onClose: () => void;
}

/** Which registrations are converted and which are not, before it starts. */
function Preview({ rows }: { rows: HajjRegistrationListRow[] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const convertible = rows.filter((row) => canConvertRegistration(row.status));
  const skipped = rows.filter((row) => !canConvertRegistration(row.status));
  return (
    <>
      <HajjDialogList
        title={translate('bulkRecipients', { count: convertible.length })}
        lines={convertible.map((row) => ({
          id: row.id,
          name: row.name,
          note: <bdi>{row.registrationNumber}</bdi>,
        }))}
      />
      {skipped.length > 0 && (
        <HajjDialogList
          isMuted
          title={translate('bulkSkipped', { count: skipped.length })}
          lines={skipped.map((row) => ({
            id: row.id,
            name: row.name,
            note: (
              <HajjSkipReasonText
                reason={row.status === 'no_package' ? 'no_package' : 'package_not_reported'}
              />
            ),
          }))}
        />
      )}
    </>
  );
}

/** Cards #772 and #764: converts the picked registrations; open for as long as it works. */
export default function HajjBulkConvert({ rows, onFinished, onClose }: HajjBulkConvertProps) {
  const translate = useTranslations('hajj.dashboard.conversion');
  // Converting refreshes the list behind the dialog; what is converted stays what was picked.
  const [picked] = useState(rows);
  const { state, convert } = useHajjBulkConversion(onFinished);
  if (state.step === 'done') {
    return <HajjBulkConversionResult rows={picked} {...state} onClose={onClose} />;
  }
  const isBusy = state.step === 'converting';
  const ids = picked.filter((row) => canConvertRegistration(row.status)).map((row) => row.id);
  return (
    <HajjDialog
      icon={ArrowRight}
      title={translate('bulkTitle')}
      subtitle={translate('bulkIntro')}
      onClose={onClose}
      isBusy={isBusy}
      footer={
        <>
          <button type="button" className={DIALOG_CANCEL} disabled={isBusy} onClick={onClose}>
            {translate('cancel')}
          </button>
          <button
            type="button"
            className={DIALOG_CONFIRM}
            disabled={isBusy || ids.length === 0}
            onClick={() => void convert(ids)}
          >
            {translate('bulkSend', { count: ids.length })}
          </button>
        </>
      }
    >
      <Preview rows={picked} />
      {state.step === 'converting' && (
        <p role="status">{translate('bulkProgress', { done: state.done, count: state.count })}</p>
      )}
    </HajjDialog>
  );
}
