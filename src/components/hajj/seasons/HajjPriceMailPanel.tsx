'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { HajjSeasonApiError } from '@/lib/repositories/hajj-season-api-error';
import ConfirmationModal from '@/components/modals/ConfirmationModal';
import { useMailHajjPrices } from '@/hooks/queries/useHajjSeasons';

import type { HajjSeasonDetail } from '@/lib/services/hajj-seasons/hajj-season-types';

// Card #764: visitors leave their address to hear the prices. Here the organiser sees how many wait
// and mails them all once. The page of the season is in the mail, so it has to be published.

type PriceMail = ReturnType<typeof useMailHajjPrices>;

function PriceMailOutcome({ mail }: { mail: PriceMail }) {
  const translate = useTranslations('hajj.seasonForm.priceMail');
  if (mail.error) {
    const { error } = mail;
    const fromServer = error instanceof HajjSeasonApiError && !error.usesGenericMessage;
    return (
      <p role="alert" className="mt-3 text-red-700">
        {fromServer ? error.message : translate('failed')}
      </p>
    );
  }
  if (!mail.data) {
    return null;
  }
  const { sent, waiting } = mail.data;
  return (
    <div className="mt-3">
      <p role="status" className="text-green-700">
        {translate('sent', { count: sent })}
      </p>
      {waiting > 0 && (
        <p role="alert" className="text-red-700">
          {translate('left', { count: waiting })}
        </p>
      )}
    </div>
  );
}

export default function HajjPriceMailPanel({ season }: { season: HajjSeasonDetail }) {
  const translate = useTranslations('hajj.seasonForm.priceMail');
  const [asking, setAsking] = useState(false);
  const mail = useMailHajjPrices(season.id);
  const { waitingForPrices: waiting, status } = season;
  if (!season.values.features.updates && !waiting && !mail.data) {
    return null;
  }
  const isPublished = status === 'published';
  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="text-lg font-semibold text-gray-900">{translate('title')}</h2>
      <p className="mt-1 text-gray-700">{translate('waiting', { count: waiting })}</p>
      {waiting > 0 && !isPublished && (
        <p className="mt-1 text-gray-600">{translate('publishFirst')}</p>
      )}
      {waiting > 0 && isPublished && (
        <button
          type="button"
          onClick={() => setAsking(true)}
          disabled={mail.isPending}
          className="mt-4 rounded-lg border-2 border-yellow-500 px-5 py-2 font-medium text-yellow-600 hover:bg-yellow-50 disabled:opacity-50"
        >
          {mail.isPending ? translate('sending') : translate('button')}
        </button>
      )}
      <PriceMailOutcome mail={mail} />
      <ConfirmationModal
        isOpen={asking}
        title={translate('confirmTitle')}
        message={translate('confirmMessage', { count: waiting })}
        confirmButtonText={translate('confirm')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          mail.mutate();
        }}
      />
    </section>
  );
}
