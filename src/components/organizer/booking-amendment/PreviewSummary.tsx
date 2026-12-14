'use client';

import { errorText, priceSourceLabel, warningText } from '@/lib/booking-amendment/amendment-copy';
import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import { useAmendmentText } from '@/hooks/useAmendmentText';

import { WizardNotice } from './WizardControls';

import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';
import type {
  AmendmentIssue,
  AmendmentLine,
} from '@/lib/services/booking/amendment/amendment-types';

function useMoney(): (amount: number | null) => string {
  const { locale } = useAmendmentText();
  return (amount) => (amount === null ? '—' : formatEuro(amount, locale));
}

function LineRow({ line }: { line: AmendmentLine }) {
  const text = useAmendmentText();
  const money = useMoney();
  return (
    <tr className="border-t border-gray-100">
      <td className="py-2 pe-3">{line.label}</td>
      <td className="py-2 pe-3 text-end">
        <bdi>{money(line.old)}</bdi>
      </td>
      <td className="py-2 pe-3 text-end">
        <bdi>{money(line.new)}</bdi>
      </td>
      <td className="py-2 text-sm text-gray-600">{priceSourceLabel(line.price_source, text)}</td>
    </tr>
  );
}

/** Lines old → new with their price source ("prijs van toen" / "huidige prijs"). */
export function PreviewLines({ lines }: { lines: AmendmentLine[] }) {
  const { translate } = useAmendmentText();
  return (
    <table className="w-full text-start" data-testid="amendment-lines">
      <thead>
        <tr className="text-sm text-gray-600">
          <th className="pb-2 font-medium">{translate('overview.description')}</th>
          <th className="pb-2 text-end font-medium">{translate('overview.old')}</th>
          <th className="pb-2 text-end font-medium">{translate('overview.new')}</th>
          <th className="pb-2 font-medium">{translate('overview.price')}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line, index) => (
          <LineRow key={`${line.label}-${index}`} line={line} />
        ))}
      </tbody>
    </table>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div
      className={`flex justify-between ${strong ? 'font-semibold text-gray-900' : 'text-gray-700'}`}
    >
      <dt>{label}</dt>
      <dd>
        <bdi>{value}</bdi>
      </dd>
    </div>
  );
}

/** Totals, paid and the open amount or credit after the change. */
export function PreviewTotals({ preview }: { preview: AmendmentPreview }) {
  const { translate } = useAmendmentText();
  const money = useMoney();
  const showDiscount = preview.discount.old > 0 || preview.discount.new > 0;
  return (
    <dl className="space-y-1 rounded-lg bg-gray-50 p-4" data-testid="amendment-totals">
      {showDiscount && (
        <TotalRow
          label={translate('overview.discount')}
          value={`${money(preview.discount.old)} → ${money(preview.discount.new)}`}
        />
      )}
      <TotalRow label={translate('overview.oldTotal')} value={money(preview.old_total)} />
      <TotalRow label={translate('overview.newTotal')} value={money(preview.new_total)} strong />
      <TotalRow label={translate('overview.paid')} value={money(preview.paid)} />
      {preview.credit_after > 0 ? (
        <TotalRow label={translate('overview.credit')} value={money(preview.credit_after)} strong />
      ) : (
        <TotalRow
          label={translate('overview.outstanding')}
          value={money(preview.balance_after)}
          strong
        />
      )}
    </dl>
  );
}

/** Warnings as yellow notices; errors as red notices (they block "Bevestigen"). */
export function PreviewIssues({
  warnings,
  errors,
}: {
  warnings: AmendmentIssue[];
  errors: AmendmentIssue[];
}) {
  const text = useAmendmentText();
  return (
    <div className="space-y-2">
      {warnings.map((issue, index) => (
        <WizardNotice key={`${issue.code}-${index}`} tone="warning" testId="amendment-warning">
          {warningText(issue, text)}
        </WizardNotice>
      ))}
      {errors.map((issue, index) => (
        <WizardNotice key={`${issue.code}-${index}`} tone="error" testId="amendment-error">
          {errorText(issue, text)}
        </WizardNotice>
      ))}
    </div>
  );
}
