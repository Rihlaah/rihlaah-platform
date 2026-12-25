'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { buildHajjTripHref } from '@/lib/utils/hajj-dashboard-paths';

import type {
  HajjConversionResult,
  HajjConvertedDocument,
  HajjConvertedPerson,
} from '@/lib/services/hajj-conversion/conversion-types';

// Card #772: what happened: per traveller the account, the documents that did not come over and
// whether the mail went.

export function HajjAccountLines({ persons }: { persons: HajjConvertedPerson[] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  return (
    <ul className="text-sm text-gray-700">
      {persons.map((person) => (
        <li key={person.personId}>
          {translate(`account.${person.account}`, { name: person.name })}
        </li>
      ))}
    </ul>
  );
}

export function HajjFailedDocuments({ documents }: { documents: HajjConvertedDocument[] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const failed = documents.filter((document) => document.outcome === 'failed');
  if (failed.length === 0) {
    return null;
  }
  return (
    <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">{translate('documentsFailed')}</p>
      <ul className="list-disc ps-5">
        {failed.map((document) => (
          <li key={`${document.personId}-${document.kind}`}>
            {translate('documentOf', {
              kind: translate(`kind.${document.kind}`),
              name: document.name,
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function HajjMailLine({ mail }: { mail: HajjConversionResult['mail'] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  return <p className="text-sm text-gray-700">{translate(`mail.${mail}`)}</p>;
}

export default function HajjConversionOutcome({ result }: { result: HajjConversionResult }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const actions = useTranslations('hajj.dashboard.actions');
  return (
    <div className="flex flex-col gap-3 text-start" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
      <p role="status" className="font-medium text-gray-900">
        {translate('done', { trip: result.trip.name })}
      </p>
      <HajjAccountLines persons={result.persons} />
      <HajjFailedDocuments documents={result.documents} />
      <HajjMailLine mail={result.mail} />
      <Link
        href={buildHajjTripHref(result.trip.id)}
        className="self-start text-sm font-medium text-gray-900 underline"
      >
        {actions('toTrip')}
      </Link>
    </div>
  );
}
