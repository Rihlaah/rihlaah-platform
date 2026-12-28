'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { TriangleAlert } from 'lucide-react';

import {
  HAJJ_ORGANIZER_CODES,
  type HajjConversionPreview,
  type HajjMissingDetail,
} from '@/lib/services/hajj-conversion/conversion-types';
import { hajjSeasonPackagesPath } from '@/lib/services/hajj-seasons/hajj-season-paths';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';
import HajjDialogList from '@/components/hajj/dialog/HajjDialogList';
import { useHajjMissingLines } from '@/hooks/useHajjMissingLines';
import { type HajjPackageLinkState, useHajjPackageLink } from '@/hooks/useHajjPackageLink';

const TRIP_MISSING = 'PACKAGE_TRIP_MISSING';
const STATUS_WRONG = 'STATUS_NOT_PACKAGE_BOUGHT';

const isForOrganizer = ({ code }: HajjMissingDetail) => HAJJ_ORGANIZER_CODES.includes(code);

/** What the organiser has to solve, each with where to do it. */
function OrganizerProblems({ preview }: { preview: HajjConversionPreview }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const linesOf = useHajjMissingLines();
  const problems = preview.missing.filter(isForOrganizer);
  if (problems.length === 0) {
    return null;
  }
  const needsTrip = problems.some(({ code }) => code === TRIP_MISSING);
  const others = linesOf(problems.filter(({ code }) => code !== TRIP_MISSING));
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold text-gray-700">{translate('byOrganizer')}</h3>
      <ul className="divide-y divide-yellow-200 rounded-lg border border-yellow-300 bg-yellow-50 text-yellow-900">
        {needsTrip && (
          <li className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
            {translate('packageTrip', { name: preview.packageName ?? '' })}
            <Link
              href={hajjSeasonPackagesPath(preview.seasonId)}
              className="font-medium text-gray-900 underline"
            >
              {translate('linkTrip')}
            </Link>
          </li>
        )}
        {others.map((line) => (
          <li key={line.id} className="px-4 py-3">
            {line.name} (<span data-ph-mask>{line.note}</span>)
          </li>
        ))}
      </ul>
    </section>
  );
}

function AskOutcome({ status }: { status: HajjPackageLinkState }) {
  const translate = useTranslations('hajj.dashboard.conversion');
  if (status.state === 'failed') {
    return (
      <p role="alert" className="font-medium text-red-700">
        {status.message}
      </p>
    );
  }
  return (
    status.state === 'sent' && (
      <p role="status" className="font-medium text-green-700">
        {translate('askedMissing')}
      </p>
    )
  );
}

/** Asking helps only when something is the customer's to hand in and the status allows it. */
function canAskCustomer(preview: HajjConversionPreview, fromCustomer: number): boolean {
  return fromCustomer > 0 && !preview.missing.some(({ code }) => code === STATUS_WRONG);
}

/** Card #764: "not ready yet": what the organiser solves and what the customer still hands in. */
export default function HajjConversionMissing({
  registrationId,
  preview,
  onClose,
}: {
  registrationId: string;
  preview: HajjConversionPreview;
  onClose: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const linesOf = useHajjMissingLines();
  const { status, send } = useHajjPackageLink(registrationId, 'details');
  const fromCustomer = linesOf(preview.missing.filter((item) => !isForOrganizer(item)));
  const canAsk = canAskCustomer(preview, fromCustomer.length);
  const isSending = status.state === 'sending';
  return (
    <HajjDialog
      icon={TriangleAlert}
      tone="amber"
      title={translate('notReady')}
      subtitle={translate('subject', { number: preview.registrationNumber, name: preview.name })}
      isSubtitlePersonal
      onClose={onClose}
      isBusy={isSending}
      footer={
        <>
          <button type="button" className={DIALOG_CANCEL} disabled={isSending} onClick={onClose}>
            {translate('close')}
          </button>
          {canAsk && status.state !== 'sent' && (
            <button
              type="button"
              className={DIALOG_CONFIRM}
              disabled={isSending}
              onClick={() => void send()}
            >
              {translate('askMissing')}
            </button>
          )}
        </>
      }
    >
      <OrganizerProblems preview={preview} />
      {fromCustomer.length > 0 && (
        <HajjDialogList title={translate('byCustomer')} lines={fromCustomer} personal="note" />
      )}
      <AskOutcome status={status} />
    </HajjDialog>
  );
}
