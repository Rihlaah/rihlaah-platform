'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Check } from 'lucide-react';

import { POSTHOG_MASK_ATTRIBUTE } from '@/lib/observability/posthog/posthog-options';
import { buildHajjTripHref } from '@/lib/utils/hajj-dashboard-paths';
import HajjDialog, { DIALOG_CANCEL, DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import HajjConversionNotices from './HajjConversionNotices';
import HajjPersonLine from './HajjPersonLine';

import type {
  HajjAccountOutcome,
  HajjConversionResult,
} from '@/lib/services/hajj-conversion/conversion-types';

const BADGES = {
  invited: { label: 'invited', tone: 'yellow' },
  later: { label: 'later', tone: 'yellow' },
  ready: { label: 'ready', tone: 'grey' },
  linked: { label: 'linked', tone: 'grey' },
  no_email: { label: 'attention', tone: 'red' },
  no_account_pages: { label: 'attention', tone: 'red' },
  app_disabled: { label: 'attention', tone: 'red' },
  failed: { label: 'attention', tone: 'red' },
} as const satisfies Record<HajjAccountOutcome, { label: string; tone: string }>;

function Travellers({ persons }: Pick<HajjConversionResult, 'persons'>) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const main = persons.find((person) => person.isMainApplicant)?.firstName ?? '';
  return (
    <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
      {persons.map(({ personId, name, account, isMainApplicant }) => {
        const role = translate(isMainApplicant ? 'person.main' : 'account.role');
        const text = translate(`account.${account}`, { main });
        return (
          <HajjPersonLine
            key={personId}
            name={name}
            description={
              account === 'linked' ? (
                <span className="inline-block first-letter:uppercase">{text}</span>
              ) : (
                `${role} · ${text}`
              )
            }
            badge={translate(`badge.${BADGES[account].label}`)}
            tone={BADGES[account].tone}
          />
        );
      })}
    </ul>
  );
}

/** Cards #772 and #764: what happened, per traveller, and whether the mail went. */
export default function HajjConversionOutcome({
  result,
  onClose,
}: {
  result: HajjConversionResult;
  onClose: () => void;
}) {
  const translate = useTranslations('hajj.dashboard.conversion');
  const { trip, persons, registrationNumber } = result;
  return (
    <HajjDialog
      icon={Check}
      tone="green"
      title={translate('doneTitle', { trip: trip.name })}
      subtitle={translate('doneSubtitle', { number: registrationNumber, count: persons.length })}
      onClose={onClose}
      footer={
        <>
          <button type="button" className={DIALOG_CANCEL} onClick={onClose}>
            {translate('close')}
          </button>
          <Link href={buildHajjTripHref(trip.id)} className={DIALOG_CONFIRM}>
            {translate('toTrip')}
          </Link>
        </>
      }
    >
      <div role="status" className="flex flex-col gap-5" {...{ [POSTHOG_MASK_ATTRIBUTE]: '' }}>
        <Travellers persons={persons} />
        <HajjConversionNotices result={result} />
      </div>
    </HajjDialog>
  );
}
