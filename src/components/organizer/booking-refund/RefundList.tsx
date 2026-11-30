'use client';

import { formatEuro } from '@/lib/booking-amendment/amendment-money-input';
import {
  refundMethodLabel,
  refundRowsOf,
  refundStatusInfo,
  type RefundTone,
} from '@/lib/booking-refund/refund-status';
import { formatDateTimeNumeric } from '@/lib/utils/date-time';

import { WizardButton } from '../booking-amendment/WizardControls';

import type { RefundPaymentRow } from '@/lib/booking-refund/refund-types';

const TONE_CLASSES: Record<RefundTone, string> = {
  green: 'bg-green-100 text-green-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-800',
};

interface RefundListProps {
  payments: RefundPaymentRow[];
  /** Opens the modal for this failed refund; undefined = retry not possible (no credit left). */
  onRetry?: (row: RefundPaymentRow) => void;
}

function StatusBadge({ status }: { status: string | null }) {
  const info = refundStatusInfo(status);
  if (!info) {
    return <span className="text-gray-500">-</span>;
  }
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[info.tone]}`}
    >
      {info.label}
    </span>
  );
}

function RefundRow({
  row,
  onRetry,
}: {
  row: RefundPaymentRow;
  onRetry?: RefundListProps['onRetry'];
}) {
  const canRetry = Boolean(onRetry) && refundStatusInfo(row.stripe_status)?.canRetry === true;
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-2 py-2"
      data-testid={`refund-row-${row.id}`}
    >
      <span className="text-sm text-gray-600">{formatDateTimeNumeric(row.created_at)}</span>
      <span className="font-medium">{formatEuro(Math.abs(Number(row.amount)))}</span>
      <span className="text-sm text-gray-800">{refundMethodLabel(row)}</span>
      <StatusBadge status={row.stripe_status} />
      {canRetry && (
        <WizardButton
          variant="link"
          data-testid={`refund-retry-${row.id}`}
          onClick={() => onRetry?.(row)}
        >
          Opnieuw proberen
        </WizardButton>
      )}
    </li>
  );
}

/** Card #648 §5: every refund of the booking with amount, method and status. */
export default function RefundList({ payments, onRetry }: RefundListProps) {
  const rows = refundRowsOf(payments);
  if (rows.length === 0) {
    return null;
  }
  return (
    <ul className="divide-y divide-gray-100" data-testid="refund-list">
      {rows.map((row) => (
        <RefundRow key={row.id} row={row} onRetry={onRetry} />
      ))}
    </ul>
  );
}
