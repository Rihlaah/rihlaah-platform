'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import ConfirmationModal from '@/components/modals/ConfirmationModal';

import type { HajjSeasonStatusAction } from '@/hooks/queries/useHajjSeasons';
import type { HajjSeasonStatus } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: publish and withdraw a season. Each asks first and says what will happen. There is
// no archive button: that is not decided. Deleting is in HajjSeasonDelete.

interface HajjSeasonPublishPanelProps {
  status: HajjSeasonStatus;
  isBusy: boolean;
  errorMessage: string | null;
  onChange: (action: HajjSeasonStatusAction) => void;
}

function actionFor(status: HajjSeasonStatus): HajjSeasonStatusAction | null {
  if (status === 'draft') {
    return 'publish';
  }
  return status === 'published' ? 'unpublish' : null;
}

function PublishAction({
  action,
  isBusy,
  onChange,
}: {
  action: HajjSeasonStatusAction;
  isBusy: boolean;
  onChange: (action: HajjSeasonStatusAction) => void;
}) {
  const translate = useTranslations('hajj.seasonForm.publish');
  const common = useTranslations('common');
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        disabled={isBusy}
        className="mt-4 rounded-lg border-2 border-yellow-500 px-5 py-2 font-medium text-yellow-600 hover:bg-yellow-50 disabled:opacity-50"
      >
        {translate(`${action}.button`)}
      </button>
      <ConfirmationModal
        isOpen={asking}
        title={translate(`${action}.title`)}
        message={translate(`${action}.message`)}
        confirmButtonText={translate(`${action}.confirm`)}
        cancelButtonText={common('actions.cancel')}
        isLoading={isBusy}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          onChange(action);
        }}
      />
    </>
  );
}

export default function HajjSeasonPublishPanel({
  status,
  isBusy,
  errorMessage,
  onChange,
}: HajjSeasonPublishPanelProps) {
  const translate = useTranslations('hajj.seasonForm.publish');
  const statusLabels = useTranslations('hajjSeasons.status');
  const action = actionFor(status);

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-gray-900">{translate('title')}</h2>
      <p className="mt-1 text-gray-700">
        {translate.rich('status', {
          status: statusLabels(status),
          emphasis: (chunks) => <span className="font-medium">{chunks}</span>,
        })}
      </p>
      {errorMessage && (
        <p role="alert" className="mt-3 text-red-700">
          {errorMessage}
        </p>
      )}
      {action && <PublishAction action={action} isBusy={isBusy} onChange={onChange} />}
    </section>
  );
}
