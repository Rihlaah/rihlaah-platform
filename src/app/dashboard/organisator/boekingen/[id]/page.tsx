'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { Check, FileText, Link2, Wallet } from 'lucide-react';

import {
  formatPaymentDeadline,
  MAX_DEADLINE_AMOUNT,
  validateCustomDeadlineAmount,
} from '@/lib/email/payment-deadline';
import { type BookingLine, buildBookingLines } from '@/lib/services/booking/booking-line-builder';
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
  getBookingPaymentStatusLabel,
  getPaymentTypeLabel,
} from '@/lib/utils/booking-payment-labels';
import { formatDateNumeric, formatDateTimeNumeric } from '@/lib/utils/date-time';
import { formatPaymentProvider } from '@/lib/utils/payment-provider-display-label';
import {
  getPaymentStatusBadge,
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
import PilgrimsCard from '@/components/organizer/PilgrimsCard';
import BookingNotesSection from '@/components/ui/BookingNotesSection';
import {
  BookingNotFoundError,
  useBooking,
  useBookingInvoices,
  useCreateBookingPayment,
  useResendBookingCompletionEmail,
  useSendManualPaymentReminder,
} from '@/hooks/queries/useBookings';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { PaymentDeadlineUnit } from '@/lib/email/payment-deadline';
import type { PersonTypeConfigInput } from '@/lib/types/person-type';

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

function formatDate(dateString: string | null | undefined): string {
  if (!dateString) {
    return '-';
  }
  return formatDateNumeric(dateString) || '-';
}

function formatDateTime(dateString: string | null | undefined): string {
  if (!dateString) {
    return '-';
  }
  return formatDateTimeNumeric(dateString) || '-';
}

function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) {
    return '€ 0,00';
  }
  return new Intl.NumberFormat('nl-NL', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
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
  pilgrims: BookingDetail['booking']['pilgrims'],
  roomSelection: RoomSelectionItem[],
  personTypes: PersonTypeConfigInput[] | null | undefined,
): ProductLine[] {
  return buildBookingLines({
    pilgrims,
    roomSelection,
    personTypes: resolvePersonTypes(personTypes ?? null, null),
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
function buildDiscountCodeLine(booking: BookingDetail['booking']): ProductLine | null {
  const discountAmount = booking.discount_amount;
  if (!discountAmount || discountAmount <= 0) {
    return null;
  }

  const label = booking.discount_code_name ? `Korting: ${booking.discount_code_name}` : 'Korting';

  return { label, quantity: 1, unitPrice: -discountAmount, total: -discountAmount };
}

function buildProductLines(booking: BookingDetail['booking']): ProductLine[] {
  const tripName = booking.trip?.trip_name ?? null;
  const lines =
    booking.pilgrims.length > 0
      ? buildProductLinesFromPilgrims(
          booking.pilgrims,
          booking.room_selection,
          booking.person_types,
        )
      : buildProductLinesFromRoomSelection(booking.room_selection, tripName);

  for (const extra of booking.extras_selection ?? []) {
    lines.push({
      label: extra.name,
      quantity: extra.quantity,
      unitPrice: extra.unit_price,
      total: extra.total_price,
    });
  }

  const discountLine = buildDiscountCodeLine(booking);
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

// --- Sub-components ---

interface TripCardProps {
  trip: BookingDetail['booking']['trip'];
}

function TripCard({ trip }: TripCardProps) {
  if (!trip) {
    return null;
  }
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Reis" className="mb-4" />
      <div className="space-y-3">
        <div>
          <a href={`/dashboard/organisator/reizen/${trip.id}`} className="text-gray-900 underline">
            {trip.trip_name}
          </a>
        </div>
        <div className="flex items-center gap-24 text-gray-900">
          <div className="flex items-center gap-2">
            <Image src="/icons/Calendar_icon.png" alt="Kalender" width={40} height={40} />
            <span>
              {formatDate(trip.start_date)} t/m {formatDate(trip.end_date)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Image src="/icons/Guide_icon.png" alt="Begeleider" width={40} height={40} />
            <span>{trip.guide_name || '-'}</span>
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
  const productData = buildProductLines(booking);

  const columns: Column<ProductLine>[] = [
    { header: 'Product', accessor: 'label', className: 'text-left' },
    { header: 'Aantal', render: (item) => <span>{item.quantity}</span> },
    {
      header: 'Prijs',
      className: 'text-center',
      render: (item) => <div className="text-center">{formatCurrency(item.unitPrice)}</div>,
    },
    {
      header: 'Subtotaal',
      className: 'text-center',
      render: (item) => <div className="text-center font-medium">{formatCurrency(item.total)}</div>,
    },
  ];

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Producten" className="mb-4" />
      <DashboardTable
        columns={columns}
        data={productData}
        showActionColumn={false}
        scrollRegionLabel="Producten"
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
      title="Kopieer betaallink"
    >
      <Image
        src="/icons/Copy_icon.png"
        alt="Kopieer"
        width={20}
        height={20}
        className={copiedPaymentId === paymentId ? 'opacity-50' : ''}
      />
      {copiedPaymentId === paymentId && <span className="text-sm text-green-600">Gekopieerd!</span>}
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
  const { label, tone } = getPaymentStatusBadge(payment);
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ${PAYMENT_STATUS_TONE_CLASSES[tone]}`}
    >
      {label}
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
  const outstandingAmount = computeOutstandingAmount(booking);

  const columns: Column<BookingDetail['booking']['payments'][0]>[] = [
    {
      header: 'Datum & tijd',
      render: (payment) => (
        <span className="truncate text-left">{formatDateTime(payment.created_at)}</span>
      ),
      className: 'text-left',
    },
    {
      header: 'Transactie ID',
      render: (payment) => (
        <span className="text-left break-all" title={getTransactionId(payment)}>
          {getTransactionId(payment)}
        </span>
      ),
      className: 'text-left',
    },
    {
      header: 'Soort betaling',
      render: (payment) => getPaymentTypeLabel(payment.payment_type),
      className: 'text-left',
    },
    {
      header: 'Status',
      render: (payment) => <PaymentStatusBadgeView payment={payment} />,
      className: 'text-left',
    },
    {
      header: 'Bedrag',
      render: (payment) => (
        <span className="text-right font-medium">{formatCurrency(payment.amount)}</span>
      ),
      className: 'text-right',
    },
    {
      header: 'Betaalmethode',
      render: (payment) => formatPaymentProvider(payment.payment_provider),
      className: 'text-left',
    },
    {
      header: 'Omschrijving',
      render: (payment) => payment.description ?? '-',
      className: 'text-left',
    },
    {
      header: 'Betaallink',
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
        <SectionTitle title="Betalingen" className="mb-0" />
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
          + Betaling
        </button>
      </div>

      <PaymentSummaryBlock booking={booking} />

      {booking.payments && booking.payments.length > 0 ? (
        <DashboardTable
          columns={columns}
          data={booking.payments}
          showActionColumn={false}
          scrollRegionLabel="Betalingen"
        />
      ) : (
        <div className="py-4 text-center text-base text-gray-500">Geen betalingen gevonden</div>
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

function describeDocument(invoice: Invoice, invoices: Invoice[]): string | null {
  if (invoice.type === 'credit_note') {
    const credited = invoices.find((candidate) => candidate.id === invoice.credits_invoice_id);
    return credited ? `Creditnota bij ${credited.invoice_number}` : 'Creditnota';
  }
  if (invoice.is_current) {
    return 'Geldend';
  }
  const isCredited = invoices.some((candidate) => candidate.credits_invoice_id === invoice.id);
  return isCredited ? 'Gecrediteerd' : null;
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
      <SectionTitle title="Facturen &amp; Creditnota's" className="mb-4" />
      {allItems.length === 0 ? (
        <div className="py-8 text-center text-gray-500">Geen documenten beschikbaar</div>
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
                    {invoice.isVirtual
                      ? `Factuur #${invoice.invoice_number}`
                      : invoice.invoice_number}
                  </div>
                  <div className="text-sm text-gray-500">
                    {invoice.isVirtual
                      ? 'Concept'
                      : formatDate(invoice.invoice_date ?? invoice.created_at)}
                    {invoice.total_amount != null && ` · ${formatCurrency(invoice.total_amount)}`}
                  </div>
                </div>
                <DocumentLabel text={describeDocument(invoice, allItems)} />
              </div>
              <button
                type="button"
                onClick={() => handleInvoiceClick(invoice)}
                className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
              >
                Bekijk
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
        {isResendingEmail ? 'Versturen...' : 'Stuur boekingsbevestiging opnieuw'}
      </button>
      {completionToken?.used_at && (
        <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 transform rounded-lg bg-gray-900 px-3 py-2 text-sm whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
          Pelgrim heeft gegevens al definitief ingevuld
          <div className="absolute top-full left-1/2 -mt-1 -translate-x-1/2 transform border-4 border-transparent border-t-gray-900"></div>
        </div>
      )}
    </div>
  );
}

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
  const handleClose = () => {
    onClose();
  };
  const customDeadlineError =
    selectedDeadline === 'Anders' && customDeadlineValue
      ? validateCustomDeadlineAmount(customDeadlineValue, customDeadlineUnit)
      : null;

  return (
    <StandardModal
      isOpen={isOpen}
      title="Betalingsherinnering versturen"
      onClose={handleClose}
      maxWidth="md"
    >
      <div className="space-y-6">
        <p className="text-gray-700">Binnen welk termijn moet de betaling worden gedaan?</p>

        <div className="space-y-3">
          {['1 week', '72 uur', '48 uur', '24 uur', 'Anders'].map((option) => (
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
                className="mr-3 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
              />
              <span className="font-medium text-gray-800">{option}</span>
            </label>
          ))}
        </div>

        {selectedDeadline === 'Anders' && (
          <div className="flex items-end gap-3">
            <div className="flex-1">
              <label className="mb-2 block text-sm font-medium text-gray-700">Aantal</label>
              <input
                type="number"
                min="1"
                max={MAX_DEADLINE_AMOUNT[customDeadlineUnit]}
                value={customDeadlineValue}
                onChange={(e) => onCustomValueChange(e.target.value)}
                placeholder="Bijv. 5"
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
                Eenheid
              </label>
              <select
                id="deadline-unit"
                value={customDeadlineUnit}
                onChange={(e) => onCustomUnitChange(e.target.value as PaymentDeadlineUnit)}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
              >
                <option value="dagen">Dagen</option>
                <option value="uur">Uur</option>
                <option value="weken">Weken</option>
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
            Annuleren
          </button>
          <button
            type="button"
            onClick={onSend}
            disabled={
              isSendingReminder ||
              (selectedDeadline === 'Anders' &&
                (!customDeadlineValue ||
                  validateCustomDeadlineAmount(customDeadlineValue, customDeadlineUnit) !== null))
            }
            className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSendingReminder ? 'Versturen...' : 'Versturen'}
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
  onAmountChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onProviderChange: (value: 'cash' | 'online') => void;
  onSubmit: () => void;
  onClose: () => void;
}

function PaymentLinkView() {
  return (
    <div className="py-4 text-center">
      <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
        <Check className="h-8 w-8 text-green-600" />
      </div>
      <p className="font-medium text-gray-700">Betaallink aangemaakt en gestuurd naar de klant.</p>
    </div>
  );
}

function PaymentForm({
  error,
  paymentAmount,
  paymentDescription,
  paymentProvider,
  isSubmittingPayment,
  onAmountChange,
  onDescriptionChange,
  onProviderChange,
  onSubmit,
  onClose,
}: Omit<PaymentModalProps, 'isOpen' | 'generatedLink' | 'linkCopied' | 'onCopyLink'>) {
  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <div className="mb-6 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Bedrag</label>
          <div className="relative">
            <span className="absolute top-1/2 left-3 -translate-y-1/2 transform text-gray-500">
              &euro;
            </span>
            <input
              type="number"
              step="0.01"
              min="0"
              value={paymentAmount}
              onChange={(e) => onAmountChange(e.target.value)}
              className="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-8 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              placeholder="0.00"
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-gray-700">Omschrijving</label>
          <input
            type="text"
            value={paymentDescription}
            onChange={(e) => onDescriptionChange(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
            placeholder="Restbetaling"
          />
        </div>

        <div>
          <label className="mb-3 block text-sm font-medium text-gray-700">Betaalwijze</label>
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
                Online (Betaallink)
              </p>
              <p className="mt-1 text-xs text-gray-500">
                Klant kiest de betaalmethode bij het afrekenen
              </p>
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
                Contant / Overboeking
              </p>
              <p className="mt-1 text-xs text-gray-500">Reeds ontvangen</p>
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onClose}
          className="flex-1 rounded-lg border-2 border-gray-300 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          Annuleren
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmittingPayment || !paymentAmount}
          className="flex-1 rounded-lg bg-yellow-400 py-3 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmittingPayment ? 'Bezig...' : 'Aanmaken'}
        </button>
      </div>
    </div>
  );
}

function PaymentModal(props: PaymentModalProps) {
  const { isOpen, generatedLink, onClose } = props;

  return (
    <StandardModal
      isOpen={isOpen}
      title={generatedLink ? 'Betaallink aangemaakt' : 'Betaling toevoegen'}
      onClose={onClose}
      showCloseButton={!!generatedLink}
      closeButtonText="Sluiten"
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
}

interface UsePaymentModalParams {
  bookingDetail: BookingDetail | undefined;
  refetchBookingDetail: () => void;
}

function usePaymentModal({
  bookingDetail,
  refetchBookingDetail,
}: UsePaymentModalParams): PaymentModalState {
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentDescription, setPaymentDescription] = useState('Restbetaling');
  const [paymentProvider, setPaymentProvider] = useState<'cash' | 'online'>('online');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [copiedPaymentId, setCopiedPaymentId] = useState<string | null>(null);
  const createPaymentMutation = useCreateBookingPayment();

  const resetPaymentForm = useCallback(() => {
    setPaymentAmount('');
    setPaymentDescription('Restbetaling');
    setPaymentProvider('online');
    setGeneratedLink(null);
    setPaymentError(null);
  }, []);

  const openPaymentModal = useCallback(() => {
    if (!bookingDetail?.booking) {
      return;
    }
    const outstanding = computeOutstandingAmount(bookingDetail.booking);
    setPaymentAmount(outstanding > 0 ? outstanding.toFixed(2) : '');
    setPaymentDescription('Restbetaling');
    setPaymentProvider('online');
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
      setPaymentError('Voer een geldig bedrag in');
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
      });
      if (paymentProvider === 'cash') {
        closePaymentModal();
      } else if (data.payment_link) {
        setGeneratedLink(data.payment_link);
      } else {
        throw new Error('Geen betaallink ontvangen');
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : GENERIC_ERROR_MESSAGE;
      setPaymentError(message);
    }
  }, [
    bookingDetail,
    paymentAmount,
    paymentDescription,
    paymentProvider,
    closePaymentModal,
    createPaymentMutation,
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
      setResendMessage({ type: 'error', text: 'Er is een fout opgetreden' });
      setTimeout(() => setResendMessage(null), 5000);
    }
  }, [bookingId, loadCompletionToken, resendEmailMutation]);

  const handleSendPaymentReminder = useCallback(async () => {
    if (!bookingDetail?.booking) {
      return;
    }
    setResendMessage(null);
    try {
      const deadlineString =
        selectedDeadline === 'Anders' && customDeadlineValue && customDeadlineUnit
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
        text: 'Er is een fout opgetreden bij het versturen van de betalingsherinnering.',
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
  const mainBooker = booking.main_booker;
  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Hoofdboeker" className="mb-4" />
      <div className="grid grid-cols-2 gap-8">
        <div className="space-y-3">
          <DataField
            label="Volledige naam"
            value={
              mainBooker?.first_name && mainBooker?.last_name
                ? `${mainBooker.first_name} ${mainBooker.last_name}`
                : 'Niet ingevuld'
            }
          />
          {mainBooker?.email && (
            <DataField
              label="E-mailadres"
              value={
                <a href={`mailto:${mainBooker.email}`} className="text-gray-900 underline">
                  {mainBooker.email}
                </a>
              }
            />
          )}
          {mainBooker?.phone && <DataField label="Telefoon" value={mainBooker.phone} />}
        </div>

        <div className="space-y-3">
          <DataField label="Boekingsnummer" value={booking.booking_number} />
          <DataField label="Boekingdatum" value={formatDateTime(booking.created_at)} />
          <DataField
            label="Totale prijs"
            value={<span className="font-semibold">{formatCurrency(booking.total_amount)}</span>}
          />
          <DataField
            label="Betaalstatus"
            value={
              <span className={`${getPaymentStatusColor(booking.payment_status)} font-semibold`}>
                {getBookingPaymentStatusLabel(booking.payment_status, booking.payments ?? [])}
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
  return (
    <div className="mt-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Beheer" className="mb-4" />
      {resendMessage && (
        <div
          className={`mb-4 rounded-lg p-4 ${
            resendMessage.type === 'success'
              ? 'border border-green-200 bg-green-50 text-green-800'
              : 'border border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {resendMessage.text}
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
          Stuur betalingsherinnering
        </button>
        <BookingAmendmentButton booking={booking} onOpen={onOpenAmendModal} />
        <button
          type="button"
          onClick={onOpenCancelModal}
          disabled={booking.booking_status === 'cancelled'}
          className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Boeking annuleren
        </button>
      </div>
    </div>
  );
}

// --- Loading/Error screens ---

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="text-center">Laden...</div>
      </div>
    </div>
  );
}

interface ErrorScreenProps {
  message: string | null;
}

function ErrorScreen({ message }: ErrorScreenProps) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader />
      <div className="container mx-auto px-4 py-8">
        <div className="text-center text-red-600">{message ?? 'Boeking niet gevonden'}</div>
      </div>
    </div>
  );
}

function BookingNotFound() {
  return (
    <RecordNotFound
      currentPage="boekingen"
      title="Boeking niet gevonden"
      message="De gevraagde boeking kon niet worden gevonden."
      backLabel="Terug naar boekingen"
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
  const pilgrims = booking.pilgrims.map((pilgrim) => ({
    id: pilgrim.id,
    name: [pilgrim.first_name, pilgrim.last_name].filter(Boolean).join(' ') || 'Onbekend',
  }));
  return (
    <BookingExtrasEditor
      bookingId={bookingId}
      tripId={booking.trip?.id}
      tripStartDate={booking.trip?.start_date}
      isCancelled={booking.booking_status === 'cancelled'}
      pilgrims={pilgrims}
    />
  );
}

function BookingDetailContent() {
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
    <div className="min-h-screen bg-gray-50" data-ph-mask>
      <OrganizerHeader />

      <div className="container mx-auto px-4 py-8">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <PageTitle title={`Boeking #${booking.booking_number}`} className="mb-0" />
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
