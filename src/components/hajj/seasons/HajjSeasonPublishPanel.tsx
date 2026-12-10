'use client';

import { useState } from 'react';

import ConfirmationModal from '@/components/modals/ConfirmationModal';

import type { HajjSeasonStatusAction } from '@/hooks/queries/useHajjSeasons';
import type { HajjSeasonStatus } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #683: publish and withdraw a season. Each asks first and says what will happen. There is
// no archive and no delete button: that is not decided.

interface HajjSeasonPublishPanelProps {
  status: HajjSeasonStatus;
  isBusy: boolean;
  errorMessage: string | null;
  onChange: (action: HajjSeasonStatusAction) => void;
}

const STATUS_LABELS: Record<HajjSeasonStatus, string> = {
  draft: 'Concept',
  published: 'Gepubliceerd',
  archived: 'Gearchiveerd',
};

const ACTIONS = {
  publish: {
    button: 'Publiceren',
    title: 'Seizoen publiceren',
    message:
      'De pagina wordt zichtbaar voor iedereen en bezoekers kunnen zich aanmelden zodra de aanmelding open is.',
    confirm: 'Ja, publiceren',
  },
  unpublish: {
    button: 'Publicatie intrekken',
    title: 'Publicatie intrekken',
    message:
      'De pagina verdwijnt voor bezoekers. Bestaande aanmeldingen blijven staan. U kunt het seizoen later opnieuw publiceren.',
    confirm: 'Ja, intrekken',
  },
} as const;

function actionFor(status: HajjSeasonStatus): HajjSeasonStatusAction | null {
  if (status === 'draft') {
    return 'publish';
  }
  return status === 'published' ? 'unpublish' : null;
}

export default function HajjSeasonPublishPanel({
  status,
  isBusy,
  errorMessage,
  onChange,
}: HajjSeasonPublishPanelProps) {
  const [asking, setAsking] = useState(false);
  const action = actionFor(status);
  const texts = action ? ACTIONS[action] : null;

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-gray-900">Publicatie</h2>
      <p className="mt-1 text-gray-700">
        Status: <span className="font-medium">{STATUS_LABELS[status]}</span>
      </p>
      {errorMessage && (
        <p role="alert" className="mt-3 text-red-700">
          {errorMessage}
        </p>
      )}
      {action && texts && (
        <>
          <button
            type="button"
            onClick={() => setAsking(true)}
            disabled={isBusy}
            className="mt-4 rounded-lg border-2 border-yellow-500 px-5 py-2 font-medium text-yellow-600 hover:bg-yellow-50 disabled:opacity-50"
          >
            {texts.button}
          </button>
          <ConfirmationModal
            isOpen={asking}
            title={texts.title}
            message={texts.message}
            confirmButtonText={texts.confirm}
            cancelButtonText="Annuleren"
            isLoading={isBusy}
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false);
              onChange(action);
            }}
          />
        </>
      )}
    </section>
  );
}
