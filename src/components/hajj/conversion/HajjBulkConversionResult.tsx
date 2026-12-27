'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { CircleAlert, CircleCheck } from 'lucide-react';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { hajjRegistrationDashboardPath } from '@/lib/utils/hajj-dashboard-paths';
import HajjDialog, { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import { useHajjMissingLines } from '@/hooks/useHajjMissingLines';

import HajjConversionNotices from './HajjConversionNotices';

import type {
  HajjAccountOutcome,
  HajjBulkConversionItem,
  HajjConversionResult,
} from '@/lib/services/hajj-conversion/conversion-types';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

/** Accounts worth a line: something to look at. */
const PROBLEMS: ReadonlySet<HajjAccountOutcome> = new Set([
  'failed',
  'no_email',
  'no_account_pages',
  'app_disabled',
]);

/** Of a converted registration only what the organiser should know. */
function Converted({ result }: { result: HajjConversionResult }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const hasNotices =
    result.mail !== 'sent' || result.documents.some(({ outcome }) => outcome === 'failed');
  return (
    <>
      <p>{translate('doneTitle', { trip: result.trip.name })}</p>
      <ul>
        {result.persons
          .filter((person) => PROBLEMS.has(person.account))
          .map((person) => (
            <li key={person.personId}>
              {person.name}: {translate(`account.${person.account}`, { main: '' })}
            </li>
          ))}
      </ul>
      {hasNotices && <HajjConversionNotices result={result} />}
    </>
  );
}

function ItemOutcome({ item }: { item: HajjBulkConversionItem }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const linesOf = useHajjMissingLines();
  if (item.outcome === 'converted') {
    return <Converted result={item.result} />;
  }
  if (item.outcome === 'refused') {
    return <p>{translate('bulkRefused', { message: item.message })}</p>;
  }
  return (
    <>
      <p>{translate('bulkIncomplete')}</p>
      <ul className="list-disc ps-5">
        {linesOf(item.missing).map((line) => (
          <li key={line.id}>
            {line.name} ({line.note})
          </li>
        ))}
      </ul>
    </>
  );
}

interface ItemsProps {
  items: HajjBulkConversionItem[];
  rows: HajjRegistrationListRow[];
}

function Items({ items, rows }: ItemsProps) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const names = new Map(rows.map((row) => [row.id, row.name]));
  return (
    <ul
      className="max-h-96 divide-y divide-gray-200 overflow-y-auto rounded-lg border border-gray-200"
      tabIndex={0}
      {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}
    >
      {items.map((item) => (
        <li key={item.id} className="flex flex-col gap-1 px-4 py-3 text-sm text-gray-700">
          <span className="flex flex-wrap justify-between gap-x-4 text-base">
            <span className="font-medium text-gray-900">{names.get(item.id)}</span>
            <Link href={hajjRegistrationDashboardPath(item.id)} className="underline">
              <bdi>{item.registrationNumber ?? translate('bulkUnknown')}</bdi>
            </Link>
          </span>
          <ItemOutcome item={item} />
        </li>
      ))}
    </ul>
  );
}

interface HajjBulkConversionResultProps {
  rows: HajjRegistrationListRow[];
  results: HajjBulkConversionItem[];
  error: string | null;
  onClose: () => void;
}

/** Cards #772 and #764: per registration whether it was converted, and why not. */
export default function HajjBulkConversionResult(props: HajjBulkConversionResultProps) {
  const { rows, results, error, onClose } = props;
  const translate = useTranslations('hajj.dashboard.conversion');
  const converted = results.filter((item) => item.outcome === 'converted').length;
  const isAllWell = !error && converted === results.length;
  const notDone = results.length - converted;
  return (
    <HajjDialog
      icon={isAllWell ? CircleCheck : CircleAlert}
      tone={isAllWell ? 'green' : 'amber'}
      title={translate('bulkDone', { count: converted })}
      subtitle={notDone > 0 ? translate('bulkNotDone', { count: notDone }) : undefined}
      onClose={onClose}
      footer={
        <button type="button" className={DIALOG_CONFIRM} onClick={onClose}>
          {translate('close')}
        </button>
      }
    >
      {results.length > 0 && <Items items={results} rows={rows} />}
      {error && (
        <p role="alert" className="font-medium text-red-700">
          {error}
        </p>
      )}
    </HajjDialog>
  );
}
