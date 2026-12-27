'use client';

import { useId } from 'react';
import { useTranslations } from 'next-intl';

import { canConvertRegistration } from '@/lib/services/hajj-dashboard/registration-status';
import { splitRecipients } from '@/lib/services/hajj-package-request/bulk-request';
import { DIALOG_CONFIRM } from '@/components/hajj/dialog/HajjDialog';

import type { HajjListActions } from '@/hooks/useHajjListActions';
import type { HajjSelection } from '@/hooks/useHajjSelection';
import type { HajjRegistrationListRow } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

interface HajjSelectionBarProps {
  selection: HajjSelection;
  actions: HajjListActions;
  /** How many of the shown filter can be picked, over all pages. */
  selectableTotal: number;
  onSelectAll: () => void;
}

interface ActionButtonProps {
  label: string;
  /** Why the button does nothing; null when it can be used. */
  blockedBecause: string | null;
  onClick: () => void;
}

function ActionButton({ label, blockedBecause, onClick }: ActionButtonProps) {
  const reasonId = useId();
  return (
    // A disabled button shows no tooltip of its own in every browser: the wrapper does.
    <span title={blockedBecause ?? undefined}>
      <button
        type="button"
        className={DIALOG_CONFIRM}
        disabled={blockedBecause !== null}
        aria-describedby={blockedBecause ? reasonId : undefined}
        onClick={onClick}
      >
        {label}
      </button>
      {blockedBecause && (
        <span id={reasonId} className="sr-only">
          {blockedBecause}
        </span>
      )}
    </span>
  );
}

const countNow = (rows: HajjRegistrationListRow[], step: 'package_check' | 'details') =>
  splitRecipients(rows, { step, includeAsked: false }).recipients.length;
/** With everyone asked before, the dialog still offers to ask them again. */
const canAsk = (rows: HajjRegistrationListRow[], step: 'package_check' | 'details') =>
  splitRecipients(rows, { step, includeAsked: true }).recipients.length > 0;

function ActionButtons({
  rows,
  actions,
}: {
  rows: HajjRegistrationListRow[];
  actions: HajjListActions;
}) {
  const translate = useTranslations('hajj.dashboard.selection');
  const convertible = rows.filter((row) => canConvertRegistration(row.status)).length;
  return (
    <div className="flex flex-wrap gap-3">
      <ActionButton
        label={translate('askPackage', { count: countNow(rows, 'package_check') })}
        blockedBecause={canAsk(rows, 'package_check') ? null : translate('nonePackage')}
        onClick={() => actions.start({ kind: 'package_check', rows })}
      />
      <ActionButton
        label={translate('askDetails', { count: countNow(rows, 'details') })}
        blockedBecause={canAsk(rows, 'details') ? null : translate('noneDetails')}
        onClick={() => actions.start({ kind: 'details', rows })}
      />
      <ActionButton
        label={translate('convert', { count: convertible })}
        blockedBecause={convertible > 0 ? null : translate('noneConvert')}
        onClick={() => actions.start({ kind: 'convert', rows })}
      />
    </div>
  );
}

const LINK = 'font-medium text-gray-900 underline underline-offset-2 disabled:opacity-50';

/** Card #764: what can be done with the picked registrations. */
export default function HajjSelectionBar(props: HajjSelectionBarProps) {
  const { selection, actions, selectableTotal, onSelectAll } = props;
  const translate = useTranslations('hajj.dashboard.selection');
  const { selected, isPageSelected, clear } = selection;
  const hasMore = isPageSelected && selected.length < selectableTotal;
  return (
    <div
      role="region"
      aria-label={translate('label')}
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-yellow-300 bg-yellow-50 px-5 py-4"
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p role="status" className="font-semibold text-gray-900">
          {translate('count', { count: selected.length })}
        </p>
        {hasMore && (
          <button type="button" className={LINK} disabled={actions.isLoading} onClick={onSelectAll}>
            {translate('all', { count: selectableTotal })}
          </button>
        )}
        <button type="button" className={LINK} onClick={clear}>
          {translate('clear')}
        </button>
      </div>
      <ActionButtons rows={selected} actions={actions} />
    </div>
  );
}
