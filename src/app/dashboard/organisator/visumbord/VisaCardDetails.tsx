'use client';

import { useTranslations } from 'next-intl';

import { CircleX, Clock, FileText, History, Info, TriangleAlert } from 'lucide-react';

import {
  getApprovedVisaSummary,
  getPreviousRejectionLabel,
  getVisaCardMessage,
} from '@/lib/visa/visa-board-logic';
import SecureDocumentViewButton from '@/components/documents/SecureDocumentViewButton';
import { useVisaText } from '@/hooks/useVisaText';

import type { VisaBoardRow, VisaCardMessageKind } from '@/lib/types/visa-board';

const CHIP_CLASSES: Record<VisaCardMessageKind, string> = {
  warning: 'bg-amber-50 text-amber-800',
  info: 'bg-blue-50 text-blue-800',
  critical: 'bg-red-50 text-red-700',
  neutral: 'text-gray-500',
};

const ICON_CLASSES: Record<VisaCardMessageKind, string> = {
  warning: 'text-amber-600',
  info: 'text-blue-600',
  critical: 'text-red-600',
  neutral: 'text-gray-400',
};

function MessageIcon({ kind, row }: { kind: VisaCardMessageKind; row: VisaBoardRow }) {
  const className = `mt-px h-3.5 w-3.5 shrink-0 ${ICON_CLASSES[kind]}`;
  if (kind === 'warning') {
    return <TriangleAlert aria-hidden className={className} />;
  }
  if (kind === 'critical') {
    return <CircleX aria-hidden className={className} />;
  }
  if (kind === 'info') {
    return <Info aria-hidden className={className} />;
  }
  return row.board_column === 'requested' ? (
    <Clock aria-hidden className={className} />
  ) : (
    <History aria-hidden className={className} />
  );
}

function MessageChip({ row }: { row: VisaBoardRow }) {
  const text = useVisaText();
  const message = getVisaCardMessage(row, undefined, text);
  if (!message) {
    return null;
  }
  const padding = message.kind === 'neutral' ? 'px-0' : 'px-2 py-1';
  return (
    <p
      data-kind={message.kind}
      className={`flex items-start gap-1.5 rounded-md text-xs ${padding} ${CHIP_CLASSES[message.kind]}`}
    >
      <MessageIcon kind={message.kind} row={row} />
      {/* A rejection reason is free text about the pilgrim. */}
      <span data-ph-mask={message.kind === 'critical' || undefined}>{message.text}</span>
    </p>
  );
}

function PreviousRejectionChip({ row }: { row: VisaBoardRow }) {
  const text = useVisaText();
  const label = getPreviousRejectionLabel(row, text);
  if (!label) {
    return null;
  }
  return (
    <p className="flex items-start gap-1.5 rounded-md border border-red-300 px-2 py-1 text-xs text-red-700">
      <CircleX aria-hidden className="mt-px h-3.5 w-3.5 shrink-0 text-red-600" />
      <span data-ph-mask>{label}</span>
    </p>
  );
}

function VisaDocumentButton({
  documentId,
  interactive,
}: {
  documentId: string;
  interactive: boolean;
}) {
  const { translate } = useVisaText();
  const className =
    'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-gray-300 text-gray-700 hover:bg-gray-50';
  if (!interactive) {
    return (
      <span className={className}>
        <FileText aria-hidden className="h-4 w-4" />
      </span>
    );
  }
  return (
    <SecureDocumentViewButton
      source="pilgrim_documents"
      documentId={documentId}
      className={className}
      title={translate('card.viewDocument')}
    >
      <FileText aria-hidden className="h-4 w-4" />
      <span className="sr-only">{translate('card.viewDocument')}</span>
    </SecureDocumentViewButton>
  );
}

function ApprovedVisaDetails({ row, interactive }: { row: VisaBoardRow; interactive: boolean }) {
  const translate = useTranslations('bookings.visa');
  const summary = getApprovedVisaSummary(row);
  if (!summary) {
    return null;
  }
  return (
    <div className="flex items-end justify-between gap-2">
      <div className="text-xs text-gray-700" data-ph-mask>
        <p>
          {translate.rich('card.validUntil', {
            date: summary.validUntil,
            strong: (chunks) => (
              <strong className="font-semibold text-gray-900">
                <bdi>{chunks}</bdi>
              </strong>
            ),
          })}
        </p>
        {summary.visaNumber && (
          <p className="text-gray-500">
            {translate('card.visaNumber', { number: summary.visaNumber })}
          </p>
        )}
      </div>
      {summary.documentId && (
        <div data-no-drag>
          <VisaDocumentButton documentId={summary.documentId} interactive={interactive} />
        </div>
      )}
    </div>
  );
}

/** The card body below the name: approved details, status message and earlier rejection. */
export default function VisaCardDetails({
  row,
  interactive = true,
}: {
  row: VisaBoardRow;
  interactive?: boolean;
}) {
  return (
    <div className="mt-2 flex flex-col gap-1.5 empty:hidden">
      <ApprovedVisaDetails row={row} interactive={interactive} />
      <MessageChip row={row} />
      <PreviousRejectionChip row={row} />
    </div>
  );
}
