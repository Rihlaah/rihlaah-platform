'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { useDeleteHajjSeason } from '@/hooks/queries/useHajjSeasons';

import type { HajjSeasonStatus } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #764: a season that is not published can be deleted, with everything in it.

interface HajjSeasonDeleteProps {
  season: { id: string; name: string; status: HajjSeasonStatus; registrationCount: number };
  onDeleted?: () => void;
}

function useDeleteSeason(seasonId: string, onDone: () => void) {
  const genericError = useTranslations('hajj.seasonForm')('genericError');
  const deletion = useDeleteHajjSeason(seasonId);
  const [error, setError] = useState<string | null>(null);
  const confirm = async () => {
    setError(null);
    try {
      await deletion.mutateAsync();
      onDone();
    } catch (failure: unknown) {
      const fromServer = failure instanceof HajjSeasonApiError && !failure.usesGenericMessage;
      setError(fromServer ? failure.message : genericError);
    }
  };
  return { confirm, error, clear: () => setError(null), isBusy: deletion.isPending };
}

export default function HajjSeasonDelete({ season, onDeleted }: HajjSeasonDeleteProps) {
  const translate = useTranslations('hajjSeasons.delete');
  const [asking, setAsking] = useState(false);
  const deletion = useDeleteSeason(season.id, () => {
    setAsking(false);
    onDeleted?.();
  });
  if (season.status === 'published') {
    return null;
  }
  return (
    <>
      <button
        type="button"
        onClick={() => {
          deletion.clear();
          setAsking(true);
        }}
        className="font-medium text-red-700 hover:underline"
      >
        {translate('button')}
      </button>
      <ConfirmationModal
        isOpen={asking}
        title={translate('title')}
        message={translate('message', { name: season.name, count: season.registrationCount })}
        confirmButtonText={translate('confirm')}
        destructive
        isLoading={deletion.isBusy}
        errorMessage={deletion.error}
        onCancel={() => setAsking(false)}
        onConfirm={() => void deletion.confirm()}
      />
    </>
  );
}
