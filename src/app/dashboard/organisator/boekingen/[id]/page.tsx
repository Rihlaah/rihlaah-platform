'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { Check, FileText, Link2, Wallet } from 'lucide-react';
import { toast } from 'sonner';

import {
  formatPaymentDeadline,
  MAX_DEADLINE_AMOUNT,
  validateCustomDeadlineAmount,
} from '@/lib/email/payment-deadline';
import { depositIsMet, type DepositPosition } from '@/lib/helpers/deposit-threshold';
import { translateBookingMessage } from '@/lib/i18n/booking-messages';
import { formatCurrency as formatCurrencyForLocale } from '@/lib/i18n/format';
import { type BookingLine, buildBookingLines } from '@/lib/services/booking/booking-line-builder';
import { roomPlacesFor } from '@/lib/services/booking/pricing/person-type-lookup';
import { supabase } from '@/lib/supabase/client';
import { resolvePersonTypes } from '@/lib/types/person-type';
import { GENERIC_ERROR_MESSAGE } from '@/lib/utils/backend-error-message';
import {
  type BookingBalance,
  canRegisterPayment,
  resolveBookingBalance,
  summarizeBalance,
} from '@/lib/utils/booking-balance-summary';
import {
  bookingRowPaymentStatusKey,
  paymentMethodKey,
  paymentTypeKey,
} from '@/lib/utils/booking-label-keys';
import { formatDateNumeric } from '@/lib/utils/date-time';
import {
  getPaymentStatusBadgeKey,
  getTransactionId,
  type PaymentStatusSource,
  type PaymentStatusTone,
} from '@/lib/utils/payment-status-label';
import { isUuid } from '@/lib/utils/uuid';
import BookingExtrasEditor from '@/components/dashboard/BookingExtrasEditor';
import BookingReferenceBadge from '@/components/dashboard/BookingReferenceBadge';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import RecordNotFound from '@/components/dashboard/RecordNotFound';
import DataField from '@/components/forms/DataField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import CancelBookingModal from '@/components/modals/CancelBookingModal';
import StandardModal from '@/components/modals/StandardModal';
import BookingAmendmentButton from '@/components/organizer/booking-amendment/BookingAmendmentButton';
import BookingAmendmentWizard from '@/components/organizer/booking-amendment/BookingAmendmentWizard';
import BookingRefundCard from '@/components/organizer/booking-refund/BookingRefundCard';
import BookingBalanceSummary from '@/components/organizer/BookingBalanceSummary';
import DepositReceivedField from '@/components/organizer/DepositReceivedField';
import PilgrimsCard from '@/components/organizer/PilgrimsCard';
import RoomChoicesCard from '@/components/organizer/room-choices/RoomChoicesCard';
import RoomLinksCard from '@/components/organizer/room-links/RoomLinksCard';
import LocalDateTime from '@/components/time-zone/LocalDateTime';
import BookingNotesSection from '@/components/ui/BookingNotesSection';
import { ErrorToast } from '@/components/ui/ErrorToast';
import {
  BookingNotFoundError,
  useBooking,
  useBookingInvoices,
  useCreateBookingPayment,
  useResendBookingCompletionEmail,
  useSendManualPaymentReminder,
} from '@/hooks/queries/useBookings';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { PaymentDeadlineUnit } from '@/lib/email/payment-deadline';
import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { BookedRoom } from '@/lib/types/booked-room';
import type { PersonTypeConfigInput } from '@/lib/types/person-type';
import type { RoomLinks } from '@/lib/types/room-links';

interface RoomSelectionItem {
  room_type_label: string;
  quantity: number;
  unit_price_per_person: number;
}

interface ExtrasSelectionItem {
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

interface BookingDetail {
  booking: {
    id: string;
    booking_number: string;
    external_reference?: string | null;
    created_at: string;
    total_amount: number;
    deposit_amount: number | null;
    // Card #820: the deposit threshold and when it was met.
    required_deposit_amount?: number | null;
    deposit_received_at?: string | null;
    persons_amount?: number;
    persons_discount_amount?: number;
    // Card #242: promo/discount-code line, mirroring the invoice page.
    // Optional until the organizer-booking-detail backend deploy lands.
    discount_amount?: number | null;
    discount_code_name?: string | null;
    payment_status: string;
    booking_status: string;
    // Card #632: public.booking_balance as returned by organizer-booking-detail.
    // Optional until that backend deploy lands (see readBookingBalance).
    balance?: unknown;
    // Card #646: bookings.version (B15) and the online refund maximum (ticket 11).
    version?: number | null;
    refundable_online?: number | null;
    room_selection: RoomSelectionItem[];
    extras_selection: ExtrasSelectionItem[] | null;
    // Card #240 P3: resolved person types from the organizer-booking-detail
    // edge function (snapshot, or fetched trip config for a legacy
    // booking). Optional until that backend change deploys.
    person_types?: PersonTypeConfigInput[] | null;
    // Card #865: every booked room. Optional until that backend change deploys.
    room_inventory?: BookedRoom[] | null;
    // Card #867: the other bookings of the link group. Absent until that backend deploys.
    room_links?: RoomLinks | null;
    main_booker: {
      first_name: string | null;
      last_name: string | null;
      email: string | null;
      phone: string | null;
    } | null;
    trip: {
      id: string;
      trip_name: string;
      start_date: string;
      end_date: string;
      guide_name: string | null;
      // Card #646: 'archived' disables "Boeking wijzigen".
      status?: string | null;
    } | null;
    pilgrims: Array<{
      id: string;
      pilgrim_id: string | null;
      first_name: string | null;
      last_name: string | null;
      email: string | null;
      phone: string | null;
      type: string;
      person_type_label: string | null;
      preferred_roomtype: string | null;
      // Card #865: the booked room of that type; optional like room_inventory.
      preferred_room_number?: number | null;
      // Card #867: this person's room gets no letter; optional like room_links.
      room_unlinked?: boolean;
      // Card #636: 0 = no room place. Optional until the backend deploy lands.
      room_places?: number | null;
      pilgrim: {
        id: string;
        email: string | null;
        first_name: string | null;
        last_name: string | null;
      } | null;
    }>;
    notes: Array<{
      id: string;
      note_text: string;
      attachments: string[];
      created_at: string;
      updated_at: string;
      author_name: string;
      author_id: string | null;
    }>;
    payments: Array<{
      id: string;
      amount: number;
      currency: string;
      payment_type: string;
      payment_provider: string | null;
      external_payment_id?: string | null;
      external_status?: string | null;
      external_refund_id?: string | null;
      external_refund_status?: string | null;
      stripe_status: string | null;
      stripe_payment_intent_id: string | null;
      description: string | null;
      payment_link: string | null;
      created_at: string;
      // Card #648: per original payment, what was already refunded from it.
      refunded_amount?: number | null;
    }>;
  };
}

interface CompletionToken {
  id: string;
  token: string;
  used_at: string | null;
  expires_at: string;
  created_at: string;
}

interface Invoice {
  id: string;
  invoice_number: string;
  type: string;
  created_at: string;
  invoice_date?: string | null;
  total_amount?: number | null;
  credits_invoice_id?: string | null;
  is_current?: boolean;
  isVirtual?: boolean;
}

interface ProductLine {
  label: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

// --- Formatting helpers ---

function formatDate(dateString: string | null | undefined, locale: EnabledLocale): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumeric(dateString, undefined, locale) || '-';
}

function formatCurrency(amount: number | null | undefined, locale: EnabledLocale): string {
  return formatCurrencyForLocale(amount ?? 0, locale);
}

/** An amount that stays left-to-right inside Arabic text. */
function Money({ amount }: { amount: number | null | undefined }) {
  const locale = useAppLocale();
  return <bdi>{formatCurrency(amount, locale)}</bdi>;
}

function getPaymentStatusColor(status: string): string {
  switch (status) {
    case 'paid':
      return 'text-green-700';
    case 'deposit_paid':
      return 'text-orange-600';
    case 'overpaid':
      return 'text-blue-600';
    case 'unpaid':
    case 'awaiting_payment':
    case 'failed':
      return 'text-red-600';
    default:
      return 'text-gray-600';
  }
}

// --- Payment type helper ---

function derivePaymentType(description: string): string {
  const lower = description.toLowerCase();
  if (lower.includes('aanbetaling') || lower.includes('deposit')) {
    return 'deposit';
  }
  if (lower.includes('volledig') || lower.includes('full')) {
    return 'full';
  }
  return 'remainder';
}

// --- Product line builders ---

function describeBookingLine(line: BookingLine): string {
  return line.roomType ? `${line.label} - ${line.roomType}` : line.label;
}

function toProductLine(line: BookingLine): ProductLine {
  return {
    label: describeBookingLine(line),
    quantity: line.quantity,
    unitPrice: line.unitPrice,
    total: line.lineTotal,
  };
}

// The organizer-booking-detail edge function resolves and returns the
// booking's real person types (snapshot, or the trip's fetched config for a
// legacy booking) as `person_types` — resolvePersonTypes() re-normalizes it
// defensively and falls back to DEFAULT_PERSON_TYPES only while that field
// is missing (pre-deploy, or a stale cached response).
function buildProductLinesFromPilgrims(
  booking: BookingDetail['booking'],
  translateLines: Translate,
): ProductLine[] {
  return buildBookingLines({
    pilgrims: booking.pilgrims,
    roomSelection: booking.room_selection,
    personTypes: resolvePersonTypes(booking.person_types ?? null, null),
    translate: translateLines,
  }).map(toProductLine);
}

function buildProductLinesFromRoomSelection(
  roomSelection: RoomSelectionItem[],
  tripName: string | null,
): ProductLine[] {
  return roomSelection.map((room) => {
    const productName = tripName ? `${tripName} - ${room.room_type_label}` : room.room_type_label;
    return {
      label: productName,
      quantity: room.quantity,
      unitPrice: room.unit_price_per_person,
      total: room.quantity * room.unit_price_per_person,
    };
  });
}

// Mirrors the invoice page's DiscountLine wording exactly (see
// src/app/dashboard/organisator/boekingen/[id]/invoice/page.tsx).
function buildDiscountCodeLine(
  booking: BookingDetail['booking'],
  translate: Translate,
): ProductLine | null {
  const discountAmount = booking.discount_amount;
  if (!discountAmount || discountAmount <= 0) {
    return null;
  }

  const label = booking.discount_code_name
    ? translate('discountWithCode', { code: booking.discount_code_name })
    : translate('discount');

  return { label, quantity: 1, unitPrice: -discountAmount, total: -discountAmount };
}

function buildProductLines(
  booking: BookingDetail['booking'],
  translations: { products: Translate; lines: Translate },
): ProductLine[] {
  const tripName = booking.trip?.trip_name ?? null;
  const lines =
    booking.pilgrims.length > 0
      ? buildProductLinesFromPilgrims(booking, translations.lines)
      : buildProductLinesFromRoomSelection(booking.room_selection, tripName);

  for (const extra of booking.extras_selection ?? []) {
    lines.push({
      label: extra.name,
      quantity: extra.quantity,
      unitPrice: extra.unit_price,
      total: extra.total_price,
    });
  }

  const discountLine = buildDiscountCodeLine(booking, translations.products);
  if (discountLine) {
    lines.push(discountLine);
  }

  return lines;
}

// --- Amount calculations ---

function readBookingBalance(booking: BookingDetail['booking']): BookingBalance {
  return resolveBookingBalance(booking.balance, {
    totalAmount: booking.total_amount ?? 0,
    payments: booking.payments ?? [],
    isCancelled: booking.booking_status === 'cancelled',
  });
}

// Open amount for actions (payment, link, reminder): nothing to collect once cancelled.
function computeOutstandingAmount(booking: BookingDetail['booking']): number {
  if (booking.booking_status === 'cancelled') {
    return 0;
  }
  return summarizeBalance(readBookingBalance(booking)).outstanding;
}

/** Null when there is nothing to ask: the deposit was met, or the backend does not know it yet. */
function openDepositOf(booking: BookingDetail['booking']): DepositPosition | null {
  const threshold = booking.required_deposit_amount;
  if (booking.deposit_received_at || typeof threshold !== 'number') {
    return null;
  }
  return { threshold, netPaid: readBookingBalance(booking).net_paid };
}

// --- Sub-components ---

interface TripCardProps {
  trip: BookingDetail['booking']['trip'];
}

function TripCard({ trip }: TripCardProps) {
  const translate = useTranslations('bookings.detail.trip');
  const locale = useAppLocale();
  if (!trip) {
    return null;
  }
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} className="mb-4" />
      <div className="space-y-3">
        <div>
          <a href={`/dashboard/organisator/reizen/${trip.id}`} className="text-gray-900 underline">
            <bdi>{trip.trip_name}</bdi>
          </a>
        </div>
        <div className="flex items-center gap-24 text-gray-900">
          <div className="flex items-center gap-2">
            <Image
              src="/icons/Calendar_icon.png"
              alt={translate('calendarAlt')}
              width={40}
              height={40}
            />
            <span>
              {translate.rich('dateRange', {
                start: formatDate(trip.start_date, locale),
                end: formatDate(trip.end_date, locale),
                bdi: (chunks) => <bdi>{chunks}</bdi>,
              })}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Image src="/icons/Guide_icon.png" alt={translate('guideAlt')} width={40} height={40} />
            <span data-ph-mask>{trip.guide_name || '-'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

interface ProductsCardProps {
  booking: BookingDetail['booking'];
}

function ProductsCard({ booking }: ProductsCardProps) {
  const translate = useTranslations('bookings.detail.products');
  const translateLines = useTranslations('bookings.lines');
  const productData = buildProductLines(booking, { products: translate, lines: translateLines });

  const columns: Column<ProductLine>[] = [
    {
      header: translate('product'),
      accessor: 'label',
      // Wraps: the name of an extra can carry a whole hotel name.
      className: 'min-w-40 text-left whitespace-normal',
    },
    { header: translate('quantity'), render: (item) => <span>{item.quantity}</span> },
    {
      header: translate('price'),
      className: 'text-center',
      render: (item) => (
        <div className="text-center">
          <Money amount={item.unitPrice} />
        </div>
      ),
    },
    {
      header: translate('subtotal'),
      className: 'text-center',
      render: (item) => (
        <div className="text-center font-medium">
          <Money amount={item.total} />
        </div>
      ),
    },
  ];

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} className="mb-4" />
      <DashboardTable
        columns={columns}
        data={productData}
        showActionColumn={false}
        scrollRegionLabel={translate('title')}
      />
    </div>
  );
}

function PaymentSummaryBlock({ booking }: { booking: BookingDetail['booking'] }) {
  const summary = summarizeBalance(readBookingBalance(booking));
  const outstanding = computeOutstandingAmount(booking);
  return <BookingBalanceSummary summary={{ ...summary, outstanding }} />;
}

interface PaymentLinkCellProps {
  paymentLink: string | null;
  paymentId: string;
  copiedPaymentId: string | null;
  onCopy: (link: string, id: string) => void;
}

function PaymentLinkCell({
  paymentLink,
  paymentId,
  copiedPaymentId,
  onCopy,
}: PaymentLinkCellProps) {
  const translate = useTranslations('bookings.detail.payments');
  if (!paymentLink || paymentLink.trim() === '') {
    return <span className="text-gray-400">-</span>;
  }
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onCopy(paymentLink, paymentId);
      }}
      className="flex items-center gap-2 text-gray-600 transition-colors hover:text-gray-900"
      title={translate('copyLink')}
    >
      <Image
        src="/icons/Copy_icon.png"
        alt={translate('copyAlt')}
        width={20}
        height={20}
        className={copiedPaymentId === paymentId ? 'opacity-50' : ''}
      />
      {copiedPaymentId === paymentId && (
        <span className="text-sm text-green-600">{translate('copied')}</span>
      )}
    </button>
  );
}

const PAYMENT_STATUS_TONE_CLASSES: Record<PaymentStatusTone, string> = {
  green: 'bg-green-100 text-green-800',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-800',
  gray: 'bg-gray-100 text-gray-700',
};

function PaymentStatusBadgeView({ payment }: { payment: PaymentStatusSource }) {
  const translate = useTranslations('bookings');
  const { labelKey, tone } = getPaymentStatusBadgeKey(payment);
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PAYMENT_STATUS_TONE_CLASSES[tone]}`}
    >
      {translate(labelKey)}
    </span>
  );
}

interface PaymentsCardProps {
  booking: BookingDetail['booking'];
  copiedPaymentId: string | null;
  onCopyLink: (link: string, id: string) => void;
  onAddPayment: () => void;
}

function PaymentsCard({ booking, copiedPaymentId, onCopyLink, onAddPayment }: PaymentsCardProps) {
  const translate = useTranslations('bookings');
  const outstandingAmount = computeOutstandingAmount(booking);

  const columns: Column<BookingDetail['booking']['payments'][0]>[] = [
    {
      header: translate('detail.payments.dateTime'),
      render: (payment) => (
        <span className="truncate text-start">
          <LocalDateTime value={payment.created_at} fallback="-" />
        </span>
      ),
      className: 'text-left',
    },
    {
      header: translate('detail.payments.transactionId'),
      render: (payment) => (
        <bdi className="break-all" title={getTransactionId(payment)} data-ph-mask>
          {getTransactionId(payment)}
        </bdi>
      ),
      className: 'text-left',
    },
    {
      header: translate('detail.payments.type'),
      render: (payment) => translate(paymentTypeKey(payment.payment_type)),
      className: 'text-left',
    },
    {
      header: translate('detail.payments.status'),
      render: (payment) => <PaymentStatusBadgeView payment={payment} />,
      className: 'text-left',
    },
    {
      header: translate('detail.payments.amount'),
      render: (payment) => (
        <span className="text-end font-medium">
          <Money amount={payment.amount} />
        </span>
      ),
      className: 'text-end',
    },
    {
      header: translate('detail.payments.method'),
      render: (payment) =>
        payment.payment_provider ? translate(paymentMethodKey(payment.payment_provider)) : '-',
      className: 'text-left',
    },
    {
      header: translate('detail.payments.description'),
      render: (payment) => payment.description ?? '-',
      className: 'text-left',
    },
    {
      header: translate('detail.payments.link'),
      className: 'text-center',
      render: (payment) => (
        <div className="flex justify-center">
          <PaymentLinkCell
            paymentLink={payment.payment_link}
            paymentId={payment.id}
            copiedPaymentId={copiedPaymentId}
            onCopy={onCopyLink}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <SectionTitle title={translate('detail.payments.title')} className="mb-0" />
        <button
          type="button"
          onClick={onAddPayment}
          disabled={!canRegisterPayment(outstandingAmount)}
          className={`rounded px-4 py-2 font-medium transition-colors ${
            !canRegisterPayment(outstandingAmount)
              ? 'cursor-not-allowed bg-gray-300 text-gray-500'
              : 'bg-yellow-400 text-black hover:bg-yellow-500'
          }`}
        >
          {translate('detail.payments.add')}
        </button>
      </div>

      <PaymentSummaryBlock booking={booking} />

      {booking.payments && booking.payments.length > 0 ? (
        <DashboardTable
          columns={columns}
          data={booking.payments}
          showActionColumn={false}
          scrollRegionLabel={translate('detail.payments.title')}
        />
      ) : (
        <div className="py-4 text-center text-base text-gray-500">
          {translate('detail.payments.empty')}
        </div>
      )}
    </div>
  );
}

interface DocumentsCardProps {
  booking: BookingDetail['booking'];
  invoices: Invoice[];
  bookingId: string;
  onNavigate: (path: string) => void;
}

function buildDocumentItems(booking: BookingDetail['booking'], invoices: Invoice[]): Invoice[] {
  const hasInvoice = invoices.some((inv) => inv.type === 'invoice');
  const creditNotes = invoices.filter((inv) => inv.type === 'credit_note');

  if (hasInvoice) {
    return invoices;
  }

  if (booking.booking_status === 'cancelled') {
    return creditNotes;
  }

  return [
    {
      id: 'virtual-invoice',
      invoice_number: booking.booking_number,
      type: 'invoice',
      created_at: booking.created_at,
      isVirtual: true,
    },
    ...creditNotes,
  ];
}

function describeDocument(
  invoice: Invoice,
  invoices: Invoice[],
  translate: Translate,
): string | null {
  if (invoice.type === 'credit_note') {
    const credited = invoices.find((candidate) => candidate.id === invoice.credits_invoice_id);
    return credited
      ? translate('creditNoteFor', { number: credited.invoice_number })
      : translate('creditNote');
  }
  if (invoice.is_current) {
    return translate('current');
  }
  const isCredited = invoices.some((candidate) => candidate.credits_invoice_id === invoice.id);
  return isCredited ? translate('credited') : null;
}

function DocumentLabel({ text }: { text: string | null }) {
  if (!text) {
    return null;
  }
  return (
    <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700">
      {text}
    </span>
  );
}

function DocumentsCard({ booking, invoices, bookingId, onNavigate }: DocumentsCardProps) {
  const translate = useTranslations('bookings.detail.documents');
  const locale = useAppLocale();
  const allItems = buildDocumentItems(booking, invoices);

  const handleInvoiceClick = (invoice: Invoice) => {
    if (invoice.isVirtual) {
      onNavigate(`/dashboard/organisator/boekingen/${bookingId}/invoice`);
    } else {
      onNavigate(`/dashboard/organisator/boekingen/${bookingId}/invoice?invoice_id=${invoice.id}`);
    }
  };

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} className="mb-4" />
      {allItems.length === 0 ? (
        <div className="py-8 text-center text-gray-500">{translate('empty')}</div>
      ) : (
        <div className="space-y-3">
          {allItems.map((invoice) => (
            <div
              key={invoice.id}
              className="flex items-center justify-between rounded-lg border border-gray-200 p-4 transition-colors hover:bg-gray-50"
            >
              <div className="flex items-center gap-3">
                <FileText
                  className={`h-5 w-5 ${
                    invoice.type === 'credit_note' ? 'text-orange-600' : 'text-gray-600'
                  }`}
                />
                <div>
                  <div
                    className={`font-medium ${
                      invoice.type === 'credit_note' ? 'text-orange-600' : 'text-gray-900'
                    }`}
                  >
                    {invoice.isVirtual ? (
                      translate('virtualInvoice', { number: invoice.invoice_number })
                    ) : (
                      <bdi>{invoice.invoice_number}</bdi>
                    )}
                  </div>
                  <div className="text-sm text-gray-500">
                    {invoice.isVirtual ? (
                      translate('draft')
                    ) : (
                      <bdi>{formatDate(invoice.invoice_date ?? invoice.created_at, locale)}</bdi>
                    )}
                    {invoice.total_amount != null && (
                      <>
                        {' · '}
                        <Money amount={invoice.total_amount} />
                      </>
                    )}
                  </div>
                </div>
                <DocumentLabel text={describeDocument(invoice, allItems, translate)} />
              </div>
              <button
                type="button"
                onClick={() => handleInvoiceClick(invoice)}
                className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
              >
                {translate('view')}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface ResendEmailButtonProps {
  isResendingEmail: boolean;
  completionToken: CompletionToken | null;
  bookingStatus: string;
  onResend: () => void;
}

function ResendEmailButton({
  isResendingEmail,
  completionToken,
  bookingStatus,
  onResend,
}: ResendEmailButtonProps) {
  const translate = useTranslations('bookings.detail');
  const isDisabled =
    isResendingEmail || completionToken?.used_at !== null || bookingStatus !== 'confirmed';

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={onResend}
        disabled={isDisabled}
        className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isResendingEmail ? translate('sending') : translate('manage.resend')}
      </button>
      {completionToken?.used_at && (
        <div className="pointer-events-none absolute start-1/2 bottom-full mb-2 -translate-x-1/2 transform rounded-lg bg-gray-900 px-3 py-2 text-sm whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100 rtl:translate-x-1/2">
          {translate('manage.formFilledIn')}
          <div className="absolute start-1/2 top-full -mt-1 -translate-x-1/2 transform border-4 border-transparent border-t-gray-900 rtl:translate-x-1/2"></div>
        </div>
      )}
    </div>
  );
}

// The term is sent to the e-mail as Dutch text, so these values stay Dutch; only the labels follow the language.
const OTHER_DEADLINE = 'Anders';
const DEADLINE_OPTIONS = [
  { value: '1 week', slug: 'oneWeek' },
  { value: '72 uur', slug: 'hours72' },
  { value: '48 uur', slug: 'hours48' },
  { value: '24 uur', slug: 'hours24' },
  { value: OTHER_DEADLINE, slug: 'other' },
] as const;

interface PaymentReminderModalProps {
  isOpen: boolean;
  selectedDeadline: string;
  customDeadlineValue: string;
  customDeadlineUnit: PaymentDeadlineUnit;
  isSendingReminder: boolean;
  onDeadlineChange: (value: string) => void;
  onCustomValueChange: (value: string) => void;
  onCustomUnitChange: (value: PaymentDeadlineUnit) => void;
  onClose: () => void;
  onSend: () => void;
}

function PaymentReminderModal({
  isOpen,
  selectedDeadline,
  customDeadlineValue,
  customDeadlineUnit,
  isSendingReminder,
  onDeadlineChange,
  onCustomValueChange,
  onCustomUnitChange,
  onClose,
  onSend,
}: PaymentReminderModalProps) {
  const translate = useTranslations('bookings.detail.reminder');
  const translateCommon = useTranslations('common');
  const translateDetail = useTranslations('bookings.detail');
  const handleClose = () => {
    onClose();
  };
  const customDeadlineError =
    selectedDeadline === OTHER_DEADLINE && customDeadlineValue
      ? validateCustomDeadlineAmount(customDeadlineValue, customDeadlineUnit, translate)
      : null;

  return (
    <StandardModal isOpen={isOpen} title={translate('title')} onClose={handleClose} maxWidth="md">
      <div className="space-y-6">
        <p className="text-gray-700">{translate('question')}</p>

        <div className="space-y-3">
          {DEADLINE_OPTIONS.map(({ value: option, slug }) => (
            <label
              key={option}
              className={`flex cursor-pointer items-center rounded-lg border-2 p-4 transition-colors ${
                selectedDeadline === option
                  ? 'border-yellow-400 bg-yellow-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <input
                type="radio"
                name="deadline"
                value={option}
                checked={selectedDeadline === option}
                onChange={(e) => onDeadlineChange(e.target.value)}
                className="me-3 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
              />
              <span className="font-medium text-gray-800">{translate(`options.${slug}`)}</span>
            </label>
          ))}
        </div>

        {selectedDeadline === OTHER_DEADLINE && (
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="mb-2 block text-sm font-medium text-gray-700">
                {translate('amount')}
              </label>
              <input
                type="number"
                min="1"
                max={MAX_DEADLINE_AMOUNT[customDeadlineUnit]}
                value={customDeadlineValue}
                onChange={(e) => onCustomValueChange(e.target.value)}
                placeholder={translate('amountPlaceholder')}
                dir="ltr"
                aria-invalid={customDeadlineError !== null}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
              />
              {customDeadlineError && (
                <p role="alert" className="mt-1 text-sm text-red-600">
                  {customDeadlineError}
                </p>
              )}
            </div>
            <div className="flex-1">
              <label
                htmlFor="deadline-unit"
                className="mb-2 block text-sm font-medium text-gray-700"
              >
                {translate('unit')}
              </label>
              <select
                id="deadline-unit"
                value={customDeadlineUnit}
                onChange={(e) => onCustomUnitChange(e.target.value as PaymentDeadlineUnit)}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
              >
                <option value="dagen">{translate('units.days')}</option>
                <option value="uur">{translate('units.hours')}</option>
                <option value="weken">{translate('units.weeks')}</option>
              </select>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-3 border-t pt-4">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg bg-gray-100 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-200"
          >
            {translateCommon('actions.cancel')}
          </button>
          <button
            type="button"
            onClick={onSend}
            disabled={
              isSendingReminder ||
              (selectedDeadline === OTHER_DEADLINE &&
                (!customDeadlineValue ||
                  validateCustomDeadlineAmount(
                    customDeadlineValue,
                    customDeadlineUnit,
                    translate,
                  ) !== null))
            }
            className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSendingReminder ? translateDetail('sending') : translate('send')}
          </button>
        </div>
      </div>
    </StandardModal>
  );
}

interface PaymentModalProps {
  isOpen: boolean;
  generatedLink: string | null;
  error: string | null;
  paymentAmount: string;
  paymentDescription: string;
  paymentProvider: 'cash' | 'online';
  isSubmittingPayment: boolean;
  /** The deposit that is still open, for a cash payment; null: no question about it. */
  openDeposit: DepositPosition | null;
  depositTicked: boolean;
  onDepositTickedChange: (ticked: boolean) => void;
  onAmountChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onProviderChange: (value: 'cash' | 'online') => void;
  onSubmit: () => void;
  onClose: () => void;
}

function PaymentLinkView() {
  const translate = useTranslations('bookings.detail.paymentModal');
  return (
    <div className="py-4 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
        <Check className="h-8 w-8 text-green-600" />
      </div>
      <p className="font-medium text-gray-700">{translate('linkSent')}</p>
    </div>
  );
}

function PaymentForm({
  error,
  paymentAmount,
  paymentDescription,
  paymentProvider,
  isSubmittingPayment,
  openDeposit,
  depositTicked,
  onDepositTickedChange,
  onAmountChange,
  onDescriptionChange,
  onProviderChange,
  onSubmit,
  onClose,
}: Omit<PaymentModalProps, 'isOpen' | 'generatedLink' | 'linkCopied' | 'onCopyLink'>) {
  const translate = useTranslations('bookings.detail.paymentModal');
  const translateCommon = useTranslations('common');
  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="mb-6 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            {translate('amount')}
          </label>
          <div className="relative">
            <span className="absolute start-3 top-1/2 -translate-y-1/2 transform text-gray-500">
              &euro;
            </span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={paymentAmount}
              onChange={(e) => onAmountChange(e.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 ps-8 pe-4 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              placeholder="0.00"
              dir="ltr"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">
            {translate('description')}
          </label>
          <input
            type="text"
            value={paymentDescription}
            onChange={(e) => onDescriptionChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            placeholder={translate('descriptionPlaceholder')}
          />
        </div>

        <div>
          <label className="mb-3 block text-sm font-medium text-gray-700">
            {translate('method')}
          </label>
          <div className="grid grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => onProviderChange('online')}
              className={`rounded-lg border-2 p-4 transition-all ${
                paymentProvider === 'online'
                  ? 'border-yellow-400 bg-yellow-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <Link2
                className={`mx-auto mb-2 h-8 w-8 ${
                  paymentProvider === 'online' ? 'text-yellow-600' : 'text-gray-400'
                }`}
              />
              <p
                className={`text-sm font-medium ${
                  paymentProvider === 'online' ? 'text-gray-900' : 'text-gray-600'
                }`}
              >
                {translate('online')}
              </p>
              <p className="mt-1 text-xs text-gray-500">{translate('onlineHint')}</p>
            </button>

            <button
              type="button"
              onClick={() => onProviderChange('cash')}
              className={`rounded-lg border-2 p-4 transition-all ${
                paymentProvider === 'cash'
                  ? 'border-yellow-400 bg-yellow-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <Wallet
                className={`mx-auto mb-2 h-8 w-8 ${
                  paymentProvider === 'cash' ? 'text-yellow-600' : 'text-gray-400'
                }`}
              />
              <p
                className={`text-sm font-medium ${
                  paymentProvider === 'cash' ? 'text-gray-900' : 'text-gray-600'
                }`}
              >
                {translate('cash')}
              </p>
              <p className="mt-1 text-xs text-gray-500">{translate('cashHint')}</p>
            </button>
          </div>
        </div>

        <DepositReceivedField
          deposit={openDeposit}
          paymentAmount={paymentAmount}
          checked={depositTicked}
          onChange={onDepositTickedChange}
        />
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-lg border-2 border-gray-300 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translateCommon('actions.cancel')}
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmittingPayment || !paymentAmount}
          className="flex-1 rounded-lg bg-yellow-400 py-3 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmittingPayment ? translateCommon('status.busy') : translate('create')}
        </button>
      </div>
    </div>
  );
}

function PaymentModal(props: PaymentModalProps) {
  const { isOpen, generatedLink, onClose } = props;
  const translate = useTranslations('bookings.detail.paymentModal');
  const translateCommon = useTranslations('common');

  return (
    <StandardModal
      isOpen={isOpen}
      title={generatedLink ? translate('linkTitle') : translate('title')}
      onClose={onClose}
      showCloseButton={!!generatedLink}
      closeButtonText={translateCommon('actions.close')}
      maxWidth="md"
    >
      {generatedLink ? <PaymentLinkView /> : <PaymentForm {...props} />}
    </StandardModal>
  );
}

// --- Custom hooks ---

/**
 * No dedicated query hook wraps `booking_completion_tokens` — kept as a
 * manual read (verbatim query), gated on `bookingId` only now that
 * booking/invoices are hook-driven with their own `enabled` gating.
 */
function useCompletionToken(bookingId: string) {
  const [completionToken, setCompletionToken] = useState<CompletionToken | null>(null);

  const loadCompletionToken = useCallback(async () => {
    try {
      const { data: token, error: supabaseError } = await supabase
        .from('booking_completion_tokens')
        .select('id, token, used_at, expires_at, created_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!supabaseError && token) {
        setCompletionToken(token as CompletionToken);
      }
    } catch {
      // intentionally ignored
    }
  }, [bookingId]);

  useEffect(() => {
    if (!bookingId) {
      return;
    }
    loadCompletionToken();
  }, [bookingId, loadCompletionToken]);

  return { completionToken, loadCompletionToken };
}

/** The payment is stored; only the tick "Aanbetaling voldaan" was not (#820). */
function warnWhenDepositNotStored(stored: boolean | undefined, message: string): void {
  if (stored === false) {
    toast.custom(() => <ErrorToast message={message} />);
  }
}

const DEFAULT_PAYMENT_DESCRIPTION = 'Restbetaling';

interface PaymentModalState {
  isPaymentModalOpen: boolean;
  paymentAmount: string;
  paymentDescription: string;
  paymentProvider: 'cash' | 'online';
  generatedLink: string | null;
  paymentError: string | null;
  isSubmittingPayment: boolean;
  copiedPaymentId: string | null;
  openPaymentModal: () => void;
  closePaymentModal: () => void;
  handleAddPayment: () => Promise<void>;
  copyPaymentLinkToClipboard: (link: string, id: string) => Promise<void>;
  setPaymentAmount: (v: string) => void;
  setPaymentDescription: (v: string) => void;
  setPaymentProvider: (v: 'cash' | 'online') => void;
  openDeposit: DepositPosition | null;
  depositTicked: boolean;
  setDepositTicked: (ticked: boolean) => void;
}

interface UsePaymentModalParams {
  bookingDetail: BookingDetail | undefined;
  refetchBookingDetail: () => void;
}

function usePaymentModal({
  bookingDetail,
  refetchBookingDetail,
}: UsePaymentModalParams): PaymentModalState {
  const translate = useTranslations('bookings');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  // The description is stored with the payment and read back for the payment type, so it stays Dutch.
  const [paymentDescription, setPaymentDescription] = useState(DEFAULT_PAYMENT_DESCRIPTION);
  const [paymentProvider, setPaymentProvider] = useState<'cash' | 'online'>('online');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [copiedPaymentId, setCopiedPaymentId] = useState<string | null>(null);
  const [depositTicked, setDepositTicked] = useState(false);
  const createPaymentMutation = useCreateBookingPayment();
  const openDeposit = useMemo(
    () =>
      bookingDetail?.booking && paymentProvider === 'cash'
        ? openDepositOf(bookingDetail.booking)
        : null,
    [bookingDetail, paymentProvider],
  );

  const resetPaymentForm = useCallback(() => {
    setPaymentAmount('');
    setPaymentDescription(DEFAULT_PAYMENT_DESCRIPTION);
    setPaymentProvider('online');
    setDepositTicked(false);
    setGeneratedLink(null);
    setPaymentError(null);
  }, []);

  const openPaymentModal = useCallback(() => {
    if (!bookingDetail?.booking) {
      return;
    }
    const outstanding = computeOutstandingAmount(bookingDetail.booking);
    setPaymentAmount(outstanding > 0 ? outstanding.toFixed(2) : '');
    setPaymentDescription(DEFAULT_PAYMENT_DESCRIPTION);
    setPaymentProvider('online');
    setDepositTicked(false);
    setGeneratedLink(null);
    setPaymentError(null);
    setIsPaymentModalOpen(true);
  }, [bookingDetail]);

  const closePaymentModal = useCallback(() => {
    setIsPaymentModalOpen(false);
    resetPaymentForm();
    refetchBookingDetail();
  }, [refetchBookingDetail, resetPaymentForm]);

  const handleAddPayment = useCallback(async () => {
    if (!bookingDetail?.booking) {
      return;
    }
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setPaymentError(translate('detail.paymentModal.invalidAmount'));
      return;
    }
    setPaymentError(null);
    try {
      const paymentType = derivePaymentType(paymentDescription);
      const data = await createPaymentMutation.mutateAsync({
        bookingId: bookingDetail.booking.id,
        amount,
        description: paymentDescription,
        provider: paymentProvider,
        paymentType,
        depositReceived: depositIsMet(openDeposit, paymentAmount, depositTicked),
      });
      if (paymentProvider === 'cash') {
        warnWhenDepositNotStored(
          data.deposit_received,
          translate('detail.paymentModal.deposit.notStored'),
        );
        closePaymentModal();
      } else if (data.payment_link) {
        setGeneratedLink(data.payment_link);
      } else {
        throw new Error(translate('detail.paymentModal.noLink'));
      }
    } catch (err: unknown) {
      const message = translateBookingMessage(
        err instanceof Error ? err.message : GENERIC_ERROR_MESSAGE,
        translate,
      );
      setPaymentError(message);
    }
  }, [
    bookingDetail,
    paymentAmount,
    paymentDescription,
    paymentProvider,
    openDeposit,
    depositTicked,
    closePaymentModal,
    createPaymentMutation,
    translate,
  ]);

  const copyPaymentLinkToClipboard = useCallback(async (paymentLink: string, paymentId: string) => {
    try {
      await navigator.clipboard.writeText(paymentLink);
      setCopiedPaymentId(paymentId);
      setTimeout(() => setCopiedPaymentId(null), 2000);
    } catch {
      // intentionally ignored
    }
  }, []);

  return {
    isPaymentModalOpen,
    paymentAmount,
    paymentDescription,
    paymentProvider,
    generatedLink,
    paymentError,
    isSubmittingPayment: createPaymentMutation.isPending,
    copiedPaymentId,
    openPaymentModal,
    closePaymentModal,
    handleAddPayment,
    copyPaymentLinkToClipboard,
    setPaymentAmount,
    setPaymentDescription,
    setPaymentProvider,
    openDeposit,
    depositTicked,
    setDepositTicked,
  };
}

interface BookingActionsState {
  isResendingEmail: boolean;
  resendMessage: { type: 'success' | 'error'; text: string } | null;
  isPaymentReminderModalOpen: boolean;
  selectedDeadline: string;
  customDeadlineValue: string;
  customDeadlineUnit: PaymentDeadlineUnit;
  isSendingReminder: boolean;
  handleResendCompletionEmail: () => Promise<void>;
  handleSendPaymentReminder: () => Promise<void>;
  closeReminderModal: () => void;
  setIsPaymentReminderModalOpen: (v: boolean) => void;
  setSelectedDeadline: (v: string) => void;
  setCustomDeadlineValue: (v: string) => void;
  setCustomDeadlineUnit: (v: PaymentDeadlineUnit) => void;
}

interface UseBookingActionsParams {
  bookingId: string;
  bookingDetail: BookingDetail | undefined;
  loadCompletionToken: () => Promise<void>;
}

function useBookingActions({
  bookingId,
  bookingDetail,
  loadCompletionToken,
}: UseBookingActionsParams): BookingActionsState {
  const translate = useTranslations('bookings.actions');
  const [resendMessage, setResendMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isPaymentReminderModalOpen, setIsPaymentReminderModalOpen] = useState(false);
  const [selectedDeadline, setSelectedDeadline] = useState<string>('48 uur');
  const [customDeadlineValue, setCustomDeadlineValue] = useState<string>('');
  const [customDeadlineUnit, setCustomDeadlineUnit] = useState<PaymentDeadlineUnit>('dagen');
  const resendEmailMutation = useResendBookingCompletionEmail();
  const reminderMutation = useSendManualPaymentReminder();

  const handleResendCompletionEmail = useCallback(async () => {
    setResendMessage(null);
    try {
      const result = await resendEmailMutation.mutateAsync(bookingId);
      if (result.success) {
        setResendMessage({ type: 'success', text: result.message });
        loadCompletionToken();
      } else {
        setResendMessage({ type: 'error', text: result.message });
      }
      setTimeout(() => setResendMessage(null), 5000);
    } catch {
      setResendMessage({ type: 'error', text: translate('resendFailed') });
      setTimeout(() => setResendMessage(null), 5000);
    }
  }, [bookingId, loadCompletionToken, resendEmailMutation, translate]);

  const handleSendPaymentReminder = useCallback(async () => {
    if (!bookingDetail?.booking) {
      return;
    }
    setResendMessage(null);
    try {
      const deadlineString =
        selectedDeadline === OTHER_DEADLINE && customDeadlineValue && customDeadlineUnit
          ? formatPaymentDeadline(Number(customDeadlineValue), customDeadlineUnit)
          : selectedDeadline;
      const result = await reminderMutation.mutateAsync({ bookingId, deadline: deadlineString });
      if (result.success) {
        setResendMessage({ type: 'success', text: result.message });
        setIsPaymentReminderModalOpen(false);
        setSelectedDeadline('48 uur');
        setCustomDeadlineValue('');
        setCustomDeadlineUnit('dagen');
        setTimeout(() => setResendMessage(null), 5000);
      } else {
        setResendMessage({ type: 'error', text: result.message });
        setTimeout(() => setResendMessage(null), 5000);
      }
    } catch {
      setResendMessage({
        type: 'error',
        text: translate('reminderFailed'),
      });
      setTimeout(() => setResendMessage(null), 5000);
    }
  }, [
    bookingDetail,
    bookingId,
    selectedDeadline,
    customDeadlineValue,
    customDeadlineUnit,
    reminderMutation,
    translate,
  ]);

  const closeReminderModal = useCallback(() => {
    setIsPaymentReminderModalOpen(false);
    setSelectedDeadline('48 uur');
    setCustomDeadlineValue('');
    setCustomDeadlineUnit('dagen');
  }, []);

  return {
    isResendingEmail: resendEmailMutation.isPending,
    resendMessage,
    isPaymentReminderModalOpen,
    selectedDeadline,
    customDeadlineValue,
    customDeadlineUnit,
    isSendingReminder: reminderMutation.isPending,
    handleResendCompletionEmail,
    handleSendPaymentReminder,
    closeReminderModal,
    setIsPaymentReminderModalOpen,
    setSelectedDeadline,
    setCustomDeadlineValue,
    setCustomDeadlineUnit,
  };
}

// --- MainBookerCard sub-component ---

interface MainBookerCardProps {
  booking: BookingDetail['booking'];
}

function MainBookerCard({ booking }: MainBookerCardProps) {
  const translate = useTranslations('bookings');
  const translateMainBooker = useTranslations('bookings.detail.mainBooker');
  const mainBooker = booking.main_booker;
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translateMainBooker('title')} className="mb-4" />
      <div className="grid grid-cols-2 gap-8">
        <div className="space-y-3">
          <DataField
            label={translateMainBooker('fullName')}
            isPersonal
            value={
              mainBooker?.first_name && mainBooker?.last_name
                ? `${mainBooker.first_name} ${mainBooker.last_name}`
                : translateMainBooker('notFilledIn')
            }
          />
          {mainBooker?.email && (
            <DataField
              label={translateMainBooker('email')}
              isPersonal
              value={
                <a href={`mailto:${mainBooker.email}`} className="text-gray-900 underline">
                  <bdi>{mainBooker.email}</bdi>
                </a>
              }
            />
          )}
          {mainBooker?.phone && (
            <DataField
              isPersonal
              label={translateMainBooker('phone')}
              value={<bdi>{mainBooker.phone}</bdi>}
            />
          )}
        </div>

        <div className="space-y-3">
          <DataField
            label={translateMainBooker('bookingNumber')}
            value={<bdi>{booking.booking_number}</bdi>}
          />
          <DataField
            label={translateMainBooker('bookingDate')}
            value={
              <bdi>
                <LocalDateTime value={booking.created_at} fallback="-" />
              </bdi>
            }
          />
          <DataField
            label={translateMainBooker('totalPrice')}
            value={
              <span className="font-semibold">
                <Money amount={booking.total_amount} />
              </span>
            }
          />
          <DataField
            label={translateMainBooker('paymentStatus')}
            value={
              <span className={`${getPaymentStatusColor(booking.payment_status)} font-semibold`}>
                {translate(bookingRowPaymentStatusKey(booking.payment_status))}
              </span>
            }
          />
        </div>
      </div>
    </div>
  );
}

interface BeheerCardProps {
  booking: BookingDetail['booking'];
  completionToken: CompletionToken | null;
  isResendingEmail: boolean;
  resendMessage: { type: 'success' | 'error'; text: string } | null;
  outstandingForBalance: number;
  onResendEmail: () => void;
  onOpenReminderModal: () => void;
  onOpenCancelModal: () => void;
  onOpenAmendModal: () => void;
}

function BeheerCard({
  booking,
  completionToken,
  isResendingEmail,
  resendMessage,
  outstandingForBalance,
  onResendEmail,
  onOpenReminderModal,
  onOpenCancelModal,
  onOpenAmendModal,
}: BeheerCardProps) {
  const translate = useTranslations('bookings.detail.manage');
  return (
    <div className="mt-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title={translate('title')} className="mb-4" />
      {resendMessage && (
        <div
          className={`mb-4 rounded-lg p-4 ${
            resendMessage.type === 'success'
              ? 'border border-green-200 bg-green-50 text-green-800'
              : 'border border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {/* A success names the address the mail went to; an error stays readable. */}
          <span data-ph-mask={resendMessage.type === 'success' || undefined}>
            {resendMessage.text}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <ResendEmailButton
          isResendingEmail={isResendingEmail}
          completionToken={completionToken}
          bookingStatus={booking.booking_status}
          onResend={onResendEmail}
        />
        <button
          type="button"
          onClick={onOpenReminderModal}
          disabled={booking.booking_status !== 'confirmed' || outstandingForBalance <= 0}
          className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('sendReminder')}
        </button>
        <BookingAmendmentButton booking={booking} onOpen={onOpenAmendModal} />
        <button
          type="button"
          onClick={onOpenCancelModal}
          disabled={booking.booking_status === 'cancelled'}
          className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('cancelBooking')}
        </button>
      </div>
    </div>
  );
}

// --- Loading/Error screens ---

function LoadingScreen() {
  const translate = useTranslations('common');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">{translate('status.loading')}</div>
      </div>
    </div>
  );
}

interface ErrorScreenProps {
  message: string | null;
}

function ErrorScreen({ message }: ErrorScreenProps) {
  const translate = useTranslations('bookings');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="text-center text-red-600">
          {message
            ? translateBookingMessage(message, translate)
            : translate('detail.notFound.title')}
        </div>
      </div>
    </div>
  );
}

function BookingNotFound() {
  const translate = useTranslations('bookings.detail.notFound');
  return (
    <RecordNotFound
      currentPage="boekingen"
      title={translate('title')}
      message={translate('message')}
      backLabel={translate('back')}
      backHref="/dashboard/organisator/boekingen/overzicht"
    />
  );
}

// --- Main page component ---

interface BookingExtrasSectionProps {
  booking: BookingDetail['booking'];
  bookingId: string;
}

function BookingExtrasSection({ booking, bookingId }: BookingExtrasSectionProps) {
  const translate = useTranslations('bookings.list');
  const personTypes = resolvePersonTypes(booking.person_types ?? null, null);
  const pilgrims = booking.pilgrims.map((pilgrim) => ({
    id: pilgrim.id,
    isMain: pilgrim.type === 'main',
    hasBed:
      (pilgrim.room_places ?? roomPlacesFor(personTypes, pilgrim.person_type_label ?? '')) > 0,
    name:
      [pilgrim.first_name, pilgrim.last_name].filter(Boolean).join(' ') ||
      translate('unknownMainBooker'),
  }));
  return (
    <BookingExtrasEditor
      bookingId={bookingId}
      tripId={booking.trip?.id}
      tripStartDate={booking.trip?.start_date}
      isCancelled={booking.booking_status === 'cancelled'}
      pilgrims={pilgrims}
      extrasSelection={booking.extras_selection}
    />
  );
}

function BookingDetailContent() {
  const translate = useTranslations('bookings.detail');
  const params = useParams();
  const router = useRouter();
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isAmendModalOpen, setIsAmendModalOpen] = useState(false);

  const bookingId = params.id as string;

  useDashboardGuard();

  const bookingQuery = useBooking(bookingId);
  const bookingDetail = bookingQuery.data as BookingDetail | undefined;
  const invoicesQuery = useBookingInvoices(bookingId);
  const invoices = (invoicesQuery.data ?? []) as unknown as Invoice[];
  const { completionToken, loadCompletionToken } = useCompletionToken(bookingId);

  const pageError = bookingQuery.error?.message ?? null;

  const paymentModal = usePaymentModal({
    bookingDetail,
    refetchBookingDetail: bookingQuery.refetch,
  });

  const bookingActions = useBookingActions({ bookingId, bookingDetail, loadCompletionToken });

  if (bookingQuery.isPending) {
    return <LoadingScreen />;
  }

  if (bookingQuery.error instanceof BookingNotFoundError) {
    return <BookingNotFound />;
  }

  if (pageError || !bookingDetail) {
    return <ErrorScreen message={pageError} />;
  }

  const { booking } = bookingDetail;
  const outstandingForBalance = computeOutstandingAmount(booking);

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />

      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <PageTitle
              title={translate('title', { bookingNumber: booking.booking_number })}
              className="mb-0"
            />
            <BookingReferenceBadge reference={booking.external_reference} />
          </div>
        </div>

        <MainBookerCard booking={booking} />

        <TripCard trip={booking.trip} />

        <ProductsCard booking={booking} />

        <BookingExtrasSection booking={booking} bookingId={bookingId} />

        <PaymentsCard
          booking={booking}
          copiedPaymentId={paymentModal.copiedPaymentId}
          onCopyLink={paymentModal.copyPaymentLinkToClipboard}
          onAddPayment={paymentModal.openPaymentModal}
        />

        <BookingRefundCard booking={booking} />

        <PilgrimsCard
          pilgrims={booking.pilgrims}
          personTypes={booking.person_types}
          onPilgrimClick={(pilgrimId) =>
            router.push(`/dashboard/organisator/pelgrims/${pilgrimId}`)
          }
        />

        <RoomChoicesCard booking={booking} />
        <RoomLinksCard booking={booking} />

        <DocumentsCard
          booking={booking}
          invoices={invoices}
          bookingId={bookingId}
          onNavigate={(path) => router.push(path)}
        />

        <BookingNotesSection bookingId={bookingId} notes={booking.notes ?? []} />

        <BeheerCard
          booking={booking}
          completionToken={completionToken}
          isResendingEmail={bookingActions.isResendingEmail}
          resendMessage={bookingActions.resendMessage}
          outstandingForBalance={outstandingForBalance}
          onResendEmail={bookingActions.handleResendCompletionEmail}
          onOpenReminderModal={() => bookingActions.setIsPaymentReminderModalOpen(true)}
          onOpenCancelModal={() => setIsCancelModalOpen(true)}
          onOpenAmendModal={() => setIsAmendModalOpen(true)}
        />
      </div>

      <CancelBookingModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        bookingId={bookingId}
        bookingNumber={booking.booking_number}
      />

      <BookingAmendmentWizard
        isOpen={isAmendModalOpen}
        onClose={() => setIsAmendModalOpen(false)}
        booking={booking}
      />

      <PaymentReminderModal
        isOpen={bookingActions.isPaymentReminderModalOpen}
        selectedDeadline={bookingActions.selectedDeadline}
        customDeadlineValue={bookingActions.customDeadlineValue}
        customDeadlineUnit={bookingActions.customDeadlineUnit}
        isSendingReminder={bookingActions.isSendingReminder}
        onDeadlineChange={bookingActions.setSelectedDeadline}
        onCustomValueChange={bookingActions.setCustomDeadlineValue}
        onCustomUnitChange={bookingActions.setCustomDeadlineUnit}
        onClose={bookingActions.closeReminderModal}
        onSend={bookingActions.handleSendPaymentReminder}
      />

      <PaymentModal
        isOpen={paymentModal.isPaymentModalOpen}
        generatedLink={paymentModal.generatedLink}
        error={paymentModal.paymentError}
        paymentAmount={paymentModal.paymentAmount}
        paymentDescription={paymentModal.paymentDescription}
        paymentProvider={paymentModal.paymentProvider}
        isSubmittingPayment={paymentModal.isSubmittingPayment}
        openDeposit={paymentModal.openDeposit}
        depositTicked={paymentModal.depositTicked}
        onDepositTickedChange={paymentModal.setDepositTicked}
        onAmountChange={paymentModal.setPaymentAmount}
        onDescriptionChange={paymentModal.setPaymentDescription}
        onProviderChange={paymentModal.setPaymentProvider}
        onSubmit={paymentModal.handleAddPayment}
        onClose={paymentModal.closePaymentModal}
      />
    </div>
  );
}

export default function BookingDetailPage() {
  const params = useParams();
  if (!isUuid(params.id as string)) {
    return <BookingNotFound />;
  }
  return <BookingDetailContent />;
}
