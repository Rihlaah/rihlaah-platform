'use client';

import { useTranslations } from 'next-intl';

import { CircleAlert } from 'lucide-react';

import { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import type { HajjListActions } from '@/hooks/useHajjListActions';
import type { HajjViewCounts } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjOpenRequestsBarProps {
  counts: HajjViewCounts;
  actions: HajjListActions;
}

const bold = {
  // eslint-disable-next-line id-length -- the tag in the text
  b: (text: React.ReactNode) => <strong className="font-semibold">{text}</strong>,
};

function Message({ packages, details }: { packages: number; details: number }) {
  const translate = useTranslations('hajj.dashboard.selection');
  if (packages === 0) {
    return translate.rich('openDetails', { count: details, ...bold });
  }
  return (
    <>
      {translate.rich('openPackage', { count: packages, ...bold })}
      {details > 0 && <> · {translate.rich('openDetailsToo', { count: details, ...bold })}</>}
    </>
  );
}

/** Card #764: who still has to be asked something. Only there when there is something to do. */
export default function HajjOpenRequestsBar({ counts, actions }: HajjOpenRequestsBarProps) {
  const translate = useTranslations('hajj.dashboard.selection');
  const packages = counts.ask_package?.registrations ?? 0;
  const details = counts.ask_details?.registrations ?? 0;
  const { askEveryone, isLoading } = actions;
  if (packages + details === 0) {
    return null;
  }
  return (
    <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-yellow-300 bg-yellow-50 px-5 py-4 text-yellow-900">
      <CircleAlert className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <Message packages={packages} details={details} />
      </p>
      {packages > 0 && (
        <button
          type="button"
          className={DIALOG_CONFIRM}
          disabled={isLoading}
          onClick={() => void askEveryone('package_check')}
        >
          {translate('askPackage', { count: packages })}
        </button>
      )}
      {details > 0 && (
        <button
          type="button"
          className={DIALOG_CONFIRM}
          disabled={isLoading}
          onClick={() => void askEveryone('details')}
        >
          {translate('askDetails', { count: details })}
        </button>
      )}
    </div>
  );
}
