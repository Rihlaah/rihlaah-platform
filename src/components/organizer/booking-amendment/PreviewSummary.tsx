'use client';

import {
  errorText,
  PRICE_SOURCE_LABELS,
  warningText,
} from '@/lib/booking-amendment/amendment-copy';
import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';

import { WizardNotice } from './WizardControls';

import type { AmendmentPreview } from '@/lib/services/booking/amendment/amendment-preview';
import type {
  AmendmentIssue,
  AmendmentLine,
} from '@/lib/services/booking/amendment/amendment-types';

function money(amount: number | null): string {
  return amount === null ? '—' : formatEuro(amount);
}

function LineRow({ line }: { line: AmendmentLine }) {
  return (
    <tr className="border-t border-gray-100">
      <td className="py-2 pr-3">{line.label}</td>
      <td className="py-2 pr-3 text-right">{money(line.old)}</td>
      <td className="py-2 pr-3 text-right">{money(line.new)}</td>
      <td className="py-2 text-sm text-gray-600">{PRICE_SOURCE_LABELS[line.price_source] ?? ''}</td>
    </tr>
  );
}

/** Lines old → new with their price source ("prijs van toen" / "huidige prijs"). */
export function PreviewLines({ lines }: { lines: AmendmentLine[] }) {
  return (
    <table className="w-full text-left" data-testid="amendment-lines">
      <thead>
        <tr className="text-sm text-gray-600">
          <th className="pb-2 font-medium">Omschrijving</th>
          <th className="pb-2 text-right font-medium">Oud</th>
          <th className="pb-2 text-right font-medium">Nieuw</th>
          <th className="pb-2 font-medium">Prijs</th>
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
      <dd>{value}</dd>
    </div>
  );
}

/** Totals, paid and the open amount or credit after the change. */
export function PreviewTotals({ preview }: { preview: AmendmentPreview }) {
  const showDiscount = preview.discount.old > 0 || preview.discount.new > 0;
  return (
    <dl className="space-y-1 rounded-lg bg-gray-50 p-4" data-testid="amendment-totals">
      {showDiscount && (
        <TotalRow
          label="Korting"
          value={`${formatEuro(preview.discount.old)} → ${formatEuro(preview.discount.new)}`}
        />
      )}
      <TotalRow label="Oud totaal" value={formatEuro(preview.old_total)} />
      <TotalRow label="Nieuw totaal" value={formatEuro(preview.new_total)} strong />
      <TotalRow label="Betaald" value={formatEuro(preview.paid)} />
      {preview.credit_after > 0 ? (
        <TotalRow label="Tegoed" value={formatEuro(preview.credit_after)} strong />
      ) : (
        <TotalRow label="Openstaand" value={formatEuro(preview.balance_after)} strong />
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
  return (
    <div className="space-y-2">
      {warnings.map((issue, index) => (
        <WizardNotice key={`${issue.code}-${index}`} tone="warning" testId="amendment-warning">
          {warningText(issue)}
        </WizardNotice>
      ))}
      {errors.map((issue, index) => (
        <WizardNotice key={`${issue.code}-${index}`} tone="error" testId="amendment-error">
          {errorText(issue)}
        </WizardNotice>
      ))}
    </div>
  );
}
