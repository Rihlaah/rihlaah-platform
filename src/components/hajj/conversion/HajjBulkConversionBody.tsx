'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';

import HajjConversionMissing from './HajjConversionMissing';
import { HajjAccountLines, HajjFailedDocuments, HajjMailLine } from './HajjConversionOutcome';

import type { HajjBulkConversionState } from '@/hooks/useHajjBulkConversion';
import type {
  HajjAccountOutcome,
  HajjBulkConversionItem,
  HajjConversionResult,
} from '@/lib/services/hajj-conversion/conversion-types';

// Card #772: the dialog of the bulk conversion, by step.

/** Accounts worth a line: something to look at, or a traveller on the main applicant's login. */
const REPORTED: ReadonlySet<HajjAccountOutcome> = new Set([
  'failed',
  'no_email',
  'no_account_pages',
  'app_disabled',
  'linked',
]);

/** Of a converted registration only what the organiser should know. */
function Problems({ result }: { result: HajjConversionResult }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const accounts = result.persons.filter((person) => REPORTED.has(person.account));
  return (
    <>
      <p>{translate('bulkConverted')}</p>
      <HajjAccountLines persons={accounts} />
      <HajjFailedDocuments documents={result.documents} />
      {result.mail !== 'sent' && <HajjMailLine mail={result.mail} />}
    </>
  );
}

function ItemOutcome({ item }: { item: HajjBulkConversionItem }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  if (item.outcome === 'converted') {
    return <Problems result={item.result} />;
  }
  if (item.outcome === 'refused') {
    return <p>{translate('bulkRefused', { message: item.message })}</p>;
  }
  return (
    <>
      <p>{translate('bulkIncomplete')}</p>
      <HajjConversionMissing missing={item.missing} />
    </>
  );
}

function Results({ results }: { results: HajjBulkConversionItem[] }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const converted = results.filter((item) => item.outcome === 'converted').length;
  return (
    <>
      <p role="status" className="font-medium text-gray-900">
        {translate('bulkSummary', { converted, skipped: results.length - converted })}
      </p>
      <ul className="flex flex-col gap-2" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
        {results.map((item) => (
          <li key={item.id} className="rounded-lg border border-gray-200 p-3 text-sm">
            <Link href={hajjRegistrationDashboardPath(item.id)} className="font-medium underline">
              <bdi>{item.registrationNumber ?? translate('bulkUnknown')}</bdi>
            </Link>
            <ItemOutcome item={item} />
          </li>
        ))}
      </ul>
    </>
  );
}

interface HajjBulkConversionBodyProps {
  state: HajjBulkConversionState;
  onConvert: () => void;
}

export default function HajjBulkConversionBody({ state, onConvert }: HajjBulkConversionBodyProps) {
  const translate = useTranslations('hajj.dashboard.conversion');
  if (state.step === 'confirm') {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-gray-700">{translate('bulkConfirm', { count: state.ids.length })}</p>
        <button
          type="button"
          onClick={onConvert}
          className="self-start rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800"
        >
          {translate('confirm')}
        </button>
      </div>
    );
  }
  if (state.step === 'converting') {
    const { done, count } = state;
    return <p role="status">{translate('bulkProgress', { done, count })}</p>;
  }
  if (state.step !== 'done') {
    return null;
  }
  return (
    <div className="flex flex-col gap-3 text-start">
      {state.results.length > 0 && <Results results={state.results} />}
      {state.error && (
        <p role="alert" className="text-sm font-medium text-red-700">
          {state.error}
        </p>
      )}
    </div>
  );
}
