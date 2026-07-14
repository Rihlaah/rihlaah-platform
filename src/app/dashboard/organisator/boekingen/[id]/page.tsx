'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { Check, Copy, FileText, Link2, Wallet } from 'lucide-react';

import { resendBookingCompletionEmail, sendManualPaymentReminder } from '@/lib/actions/booking';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import CancelBookingModal from '@/components/modals/CancelBookingModal';
import StandardModal from '@/components/modals/StandardModal';
import BookingNotesSection from '@/components/ui/BookingNotesSection';

import type { UserWithOrganization } from '@/lib/types';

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
    created_at: string;
    total_amount: number;
    deposit_amount: number | null;
    payment_status: string;
    booking_status: string;
    room_selection: RoomSelectionItem[];
    extras_selection: ExtrasSelectionItem[] | null;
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
      stripe_status: string | null;
      stripe_payment_intent_id: string | null;
      description: string | null;
      payment_link: string | null;
      created_at: string;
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
  isVirtual?: boolean;
}

interface ProductLine {
  label: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface PilgrimGroup {
  count: number;
  personTypeLabel: string;
  roomType: string;
}

// --- Formatting helpers ---

function formatDate(dateString: string | null | undefined): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleDateString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTime(dateString: string | null | undefined): string {
  if (!dateString) {
    return '-';
  }
  return new Date(dateString).toLocaleString('nl-NL', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
      return 'text-green-600';
    case 'deposit_paid':
      return 'text-orange-600';
    case 'unpaid':
    case 'awaiting_payment':
      return 'text-red-600';
    default:
      return 'text-gray-600';
  }
}

function getPaymentStatusText(status: string): string {
  switch (status) {
    case 'paid':
      return 'Betaald';
    case 'deposit_paid':
      return 'Aanbetaald';
    case 'unpaid':
    case 'awaiting_payment':
      return 'Niet betaald';
    default:
      return status;
  }
}

function getPaymentTypeText(paymentType: string): string {
  switch (paymentType) {
    case 'deposit':
      return 'Aanbetaling';
    case 'remainder':
      return 'Restbetaling';
    case 'full':
      return 'Volledig';
    default:
      return paymentType;
  }
}

function formatPaymentProvider(provider: string | null | undefined): string {
  if (!provider) {
    return '-';
  }
  const normalized = provider.toLowerCase().trim();
  switch (normalized) {
    case 'ideal':
      return 'iDEAL';
    case 'bancontact':
      return 'Bancontact';
    case 'creditcard':
    case 'credit_card':
    case 'card':
      return 'Creditcard';
    case 'cash':
    case 'contant':
      return 'Contant';
    default:
      return provider.charAt(0).toUpperCase() + provider.slice(1).toLowerCase();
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

function singularizePersonTypeLabel(label: string): string {
  if (label === 'Volwassenen') {
    return 'Volwassene';
  }
  if (label === 'Kinderen') {
    return 'Kind';
  }
  if (label.endsWith('en')) {
    return label.slice(0, -2);
  }
  return label;
}

function buildPilgrimGroups(pilgrims: BookingDetail['booking']['pilgrims']): {
  groups: Map<string, PilgrimGroup>;
  babyCount: number;
} {
  const groups = new Map<string, PilgrimGroup>();
  let babyCount = 0;

  for (const pilgrim of pilgrims) {
    const personTypeLabel = pilgrim.person_type_label ?? 'Volwassenen';
    const roomType = pilgrim.preferred_roomtype ?? '';
    const isBaby =
      !roomType &&
      (personTypeLabel.toLowerCase().includes('baby') ||
        personTypeLabel.toLowerCase().includes("baby's"));

    if (isBaby) {
      babyCount++;
      continue;
    }

    if (!roomType) {
      continue;
    }

    const key = `${personTypeLabel}|${roomType}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count++;
    } else {
      groups.set(key, { count: 1, personTypeLabel, roomType });
    }
  }

  return { groups, babyCount };
}

function buildProductLinesFromPilgrims(
  pilgrims: BookingDetail['booking']['pilgrims'],
  roomSelection: RoomSelectionItem[],
): ProductLine[] {
  const { groups, babyCount } = buildPilgrimGroups(pilgrims);
  const lines: ProductLine[] = [];

  groups.forEach((group) => {
    const roomItem = roomSelection.find((room) => room.room_type_label === group.roomType);
    const unitPrice = roomItem?.unit_price_per_person ?? 0;
    const displayPersonType = singularizePersonTypeLabel(group.personTypeLabel);

    lines.push({
      label: `${displayPersonType} - ${group.roomType}`,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  if (babyCount > 0) {
    lines.push({
      label: 'Baby (op kamer bij ouders)',
      quantity: babyCount,
      unitPrice: 0,
      total: 0,
    });
  }

  return lines;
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

function buildProductLines(booking: BookingDetail['booking']): ProductLine[] {
  const tripName = booking.trip?.trip_name ?? null;
  const lines =
    booking.pilgrims.length > 0
      ? buildProductLinesFromPilgrims(booking.pilgrims, booking.room_selection)
      : buildProductLinesFromRoomSelection(booking.room_selection, tripName);

  for (const extra of booking.extras_selection ?? []) {
    lines.push({
      label: extra.name,
      quantity: extra.quantity,
      unitPrice: extra.unit_price,
      total: extra.total_price,
    });
  }

  return lines;
}

// --- Amount calculations ---

function sumPaidPayments(payments: BookingDetail['booking']['payments']): number {
  return payments
    .filter((payment) => payment.stripe_status === 'paid' || payment.stripe_status === 'succeeded')
    .reduce((sum, payment) => sum + (parseFloat(payment.amount.toString()) || 0), 0);
}

function computeOutstandingAmount(booking: BookingDetail['booking']): number {
  if (booking.booking_status === 'cancelled') {
    return 0;
  }
  const paidAmount = sumPaidPayments(booking.payments ?? []);
  return (booking.total_amount ?? 0) - paidAmount;
}

// --- API helpers ---

async function fetchAccessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

function buildSupabaseBaseUrl(): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
  }
  return supabaseUrl.replace(/\/$/, '');
}

async function parseErrorResponse(response: Response, fallback: string): Promise<string> {
  try {
    const errorData = (await response.json()) as { error?: { message?: string } };
    return errorData.error?.message ?? fallback;
  } catch {
    return `HTTP ${response.status}: ${response.statusText}`;
  }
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
            <span>{trip.guide_name ?? 'Geen begeleider'}</span>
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
      <DashboardTable columns={columns} data={productData} showActionColumn={false} />
    </div>
  );
}

interface PaymentSummaryBlockProps {
  booking: BookingDetail['booking'];
}

function PaymentSummaryBlock({ booking }: PaymentSummaryBlockProps) {
  const totalAmount = booking.total_amount ?? 0;
  const paidAmount = sumPaidPayments(booking.payments ?? []);
  const outstandingAmount = booking.booking_status === 'cancelled' ? 0 : totalAmount - paidAmount;

  return (
    <div className="mx-auto mb-8 flex w-fit items-center justify-center gap-20 rounded-lg bg-[#fcf0d3] p-8">
      <div className="text-center">
        <div className="mb-1 text-base font-bold text-gray-700">Totaal te betalen</div>
        <div className="text-base text-gray-900">{formatCurrency(totalAmount)}</div>
      </div>
      <div className="text-center">
        <div className="mb-1 text-base font-bold text-gray-700">Betaald</div>
        <div className="text-base text-gray-900">{formatCurrency(paidAmount)}</div>
      </div>
      <div className="text-center">
        <div className="mb-1 text-base font-bold text-gray-700">Openstaand</div>
        <div className={`text-base ${outstandingAmount > 0 ? 'text-red-600' : 'text-gray-900'}`}>
          {formatCurrency(outstandingAmount)}
        </div>
      </div>
    </div>
  );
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
        <span className="text-left break-all" title={payment.stripe_payment_intent_id ?? undefined}>
          {payment.stripe_payment_intent_id ?? '-'}
        </span>
      ),
      className: 'text-left',
    },
    {
      header: 'Soort betaling',
      render: (payment) => getPaymentTypeText(payment.payment_type),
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
          disabled={outstandingAmount === 0}
          className={`rounded px-4 py-2 font-medium transition-colors ${
            outstandingAmount === 0
              ? 'cursor-not-allowed bg-gray-300 text-gray-500'
              : 'bg-yellow-400 text-black hover:bg-yellow-500'
          }`}
        >
          + Betaling
        </button>
      </div>

      <PaymentSummaryBlock booking={booking} />

      {booking.payments && booking.payments.length > 0 ? (
        <DashboardTable columns={columns} data={booking.payments} showActionColumn={false} />
      ) : (
        <div className="py-4 text-center text-base text-gray-500">Geen betalingen gevonden</div>
      )}
    </div>
  );
}

interface PilgrimsCardProps {
  pilgrims: BookingDetail['booking']['pilgrims'];
  onPilgrimClick: (pilgrimId: string) => void;
}

function PilgrimsCard({ pilgrims, onPilgrimClick }: PilgrimsCardProps) {
  type Pilgrim = BookingDetail['booking']['pilgrims'][0];

  const columns: Column<Pilgrim>[] = [
    {
      header: 'Voornaam',
      render: (pilgrim) => pilgrim.first_name ?? '-',
      className: 'text-left',
    },
    {
      header: 'Achternaam',
      render: (pilgrim) => pilgrim.last_name ?? '-',
      className: 'text-left',
    },
    {
      header: 'E-mailadres',
      render: (pilgrim) => pilgrim.pilgrim?.email ?? pilgrim.email ?? '-',
      className: 'text-left',
    },
  ];

  return (
    <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
      <SectionTitle title="Pelgrims" className="mb-4" />
      {pilgrims && pilgrims.length > 0 ? (
        <DashboardTable
          columns={columns}
          data={pilgrims}
          onRowClick={(pilgrim) => {
            if (pilgrim.pilgrim_id) {
              onPilgrimClick(pilgrim.pilgrim_id);
            }
          }}
        />
      ) : (
        <div className="py-4 text-gray-900">Geen pelgrims gevonden</div>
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
                    {invoice.isVirtual ? 'Concept' : formatDate(invoice.created_at)}
                  </div>
                </div>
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
  customDeadlineUnit: 'dagen' | 'uur';
  isSendingReminder: boolean;
  onDeadlineChange: (value: string) => void;
  onCustomValueChange: (value: string) => void;
  onCustomUnitChange: (value: 'dagen' | 'uur') => void;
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
                value={customDeadlineValue}
                onChange={(e) => onCustomValueChange(e.target.value)}
                placeholder="Bijv. 5"
                className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
              />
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
                onChange={(e) => onCustomUnitChange(e.target.value as 'dagen' | 'uur')}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
              >
                <option value="dagen">Dagen</option>
                <option value="uur">Uur</option>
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
              (selectedDeadline === 'Anders' && (!customDeadlineValue || !customDeadlineUnit))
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
  linkCopied: boolean;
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
  onCopyLink: () => void;
}

function PaymentLinkView({
  generatedLink,
  linkCopied,
  onCopyLink,
}: Pick<PaymentModalProps, 'generatedLink' | 'linkCopied' | 'onCopyLink'>) {
  return (
    <div>
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
          <Check className="h-8 w-8 text-green-600" />
        </div>
        <p className="text-gray-600">
          De betaallink is succesvol aangemaakt. Kopieer de link en deel deze met de klant.
        </p>
      </div>

      <div className="mb-6">
        <label className="mb-2 block text-sm font-medium text-gray-700">Betaallink</label>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={generatedLink ?? ''}
            className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-4 py-2 text-sm"
          />
          <button
            type="button"
            onClick={onCopyLink}
            className="rounded-lg bg-gray-100 px-4 py-2 transition-colors hover:bg-gray-200"
            title="Kopieer link"
          >
            {linkCopied ? (
              <Check className="h-5 w-5 text-green-600" />
            ) : (
              <Copy className="h-5 w-5 text-gray-600" />
            )}
          </button>
        </div>
      </div>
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
              <p className="mt-1 text-xs text-gray-500">Klant betaalt via iDEAL/Card</p>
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
      {generatedLink ? (
        <PaymentLinkView
          generatedLink={generatedLink}
          linkCopied={props.linkCopied}
          onCopyLink={props.onCopyLink}
        />
      ) : (
        <PaymentForm {...props} />
      )}
    </StandardModal>
  );
}

// --- Custom hooks ---

interface BookingLoaderState {
  bookingDetail: BookingDetail | null;
  loading: boolean;
  pageError: string | null;
  invoices: Invoice[];
  completionToken: CompletionToken | null;
  loadBookingDetail: () => Promise<void>;
  loadInvoices: () => Promise<void>;
  loadCompletionToken: () => Promise<void>;
  setPageError: (error: string | null) => void;
}

function useBookingLoader(bookingId: string, userId: string | undefined): BookingLoaderState {
  const [bookingDetail, setBookingDetail] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [completionToken, setCompletionToken] = useState<CompletionToken | null>(null);

  const loadInvoices = useCallback(async () => {
    try {
      const accessToken = await fetchAccessToken();
      const organizationId = getCurrentOrganizationId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      };
      if (organizationId) {
        headers['X-Organization-Id'] = organizationId;
      }
      const response = await fetch(`/api/organizer/bookings/${bookingId}/invoices`, { headers });
      if (response.ok) {
        const data = (await response.json()) as { invoices?: Invoice[] };
        setInvoices(data.invoices ?? []);
      }
    } catch (err: unknown) {
      console.error('Error loading invoices:', err);
    }
  }, [bookingId]);

  const loadCompletionToken = useCallback(async () => {
    try {
      const { data: token, error: supabaseError } = await supabase
        .from('booking_completion_tokens')
        .select('id, token, used_at, expires_at, created_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();
      if (!supabaseError && token) {
        setCompletionToken(token as CompletionToken);
      }
    } catch (err: unknown) {
      console.error('Error loading completion token:', err);
    }
  }, [bookingId]);

  const loadBookingDetail = useCallback(async () => {
    try {
      setLoading(true);
      setPageError(null);
      const accessToken = await fetchAccessToken();
      const cleanUrl = buildSupabaseBaseUrl();
      const response = await fetch(
        `${cleanUrl}/functions/v1/organizer-booking-detail/${bookingId}`,
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        },
      );
      if (!response.ok) {
        const errorMessage = await parseErrorResponse(response, 'Failed to load booking details');
        throw new Error(errorMessage);
      }
      const data = (await response.json()) as BookingDetail;
      setBookingDetail(data);
    } catch (err: unknown) {
      console.error('Error loading booking detail:', err);
      const message = err instanceof Error ? err.message : 'Er is een fout opgetreden';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    if (!userId || !bookingId) {
      return;
    }
    loadBookingDetail();
    loadInvoices();
    loadCompletionToken();
  }, [userId, bookingId, loadBookingDetail, loadInvoices, loadCompletionToken]);

  return {
    bookingDetail,
    loading,
    pageError,
    invoices,
    completionToken,
    loadBookingDetail,
    loadInvoices,
    loadCompletionToken,
    setPageError,
  };
}

interface PaymentModalState {
  isPaymentModalOpen: boolean;
  paymentAmount: string;
  paymentDescription: string;
  paymentProvider: 'cash' | 'online';
  generatedLink: string | null;
  isSubmittingPayment: boolean;
  linkCopied: boolean;
  copiedPaymentId: string | null;
  openPaymentModal: () => void;
  closePaymentModal: () => void;
  handleAddPayment: () => Promise<void>;
  copyPaymentLinkToClipboard: (link: string, id: string) => Promise<void>;
  copyLinkToClipboard: () => Promise<void>;
  setPaymentAmount: (v: string) => void;
  setPaymentDescription: (v: string) => void;
  setPaymentProvider: (v: 'cash' | 'online') => void;
}

interface UsePaymentModalParams {
  bookingDetail: BookingDetail | null;
  loadBookingDetail: () => Promise<void>;
  setPageError: (error: string | null) => void;
}

function usePaymentModal({
  bookingDetail,
  loadBookingDetail,
  setPageError,
}: UsePaymentModalParams): PaymentModalState {
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentDescription, setPaymentDescription] = useState('Restbetaling');
  const [paymentProvider, setPaymentProvider] = useState<'cash' | 'online'>('online');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copiedPaymentId, setCopiedPaymentId] = useState<string | null>(null);

  const resetPaymentForm = useCallback(() => {
    setPaymentAmount('');
    setPaymentDescription('Restbetaling');
    setPaymentProvider('online');
    setGeneratedLink(null);
    setLinkCopied(false);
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
    setLinkCopied(false);
    setIsPaymentModalOpen(true);
  }, [bookingDetail]);

  const closePaymentModal = useCallback(() => {
    setIsPaymentModalOpen(false);
    resetPaymentForm();
    loadBookingDetail();
  }, [loadBookingDetail, resetPaymentForm]);

  const handleAddPayment = useCallback(async () => {
    if (!bookingDetail?.booking) {
      return;
    }
    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setPageError('Voer een geldig bedrag in');
      return;
    }
    setIsSubmittingPayment(true);
    setPageError(null);
    try {
      const accessToken = await fetchAccessToken();
      const cleanUrl = buildSupabaseBaseUrl();
      const paymentType = derivePaymentType(paymentDescription);
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-payment-create`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          booking_id: bookingDetail.booking.id,
          amount,
          description: paymentDescription,
          provider: paymentProvider,
          payment_type: paymentType,
        }),
      });
      if (!response.ok) {
        const errorMessage = await parseErrorResponse(
          response,
          'Fout bij het aanmaken van betaling',
        );
        throw new Error(errorMessage);
      }
      const data = (await response.json()) as { payment_link?: string };
      if (paymentProvider === 'cash') {
        closePaymentModal();
      } else if (data.payment_link) {
        setGeneratedLink(data.payment_link);
        loadBookingDetail();
      } else {
        throw new Error('Geen betaallink ontvangen');
      }
    } catch (err: unknown) {
      console.error('Error adding payment:', err);
      const message = err instanceof Error ? err.message : 'Er is een fout opgetreden';
      setPageError(message);
    } finally {
      setIsSubmittingPayment(false);
    }
  }, [
    bookingDetail,
    paymentAmount,
    paymentDescription,
    paymentProvider,
    closePaymentModal,
    loadBookingDetail,
    setPageError,
  ]);

  const copyPaymentLinkToClipboard = useCallback(async (paymentLink: string, paymentId: string) => {
    try {
      await navigator.clipboard.writeText(paymentLink);
      setCopiedPaymentId(paymentId);
      setTimeout(() => setCopiedPaymentId(null), 2000);
    } catch (err: unknown) {
      console.error('Failed to copy link:', err);
    }
  }, []);

  const copyLinkToClipboard = useCallback(async () => {
    if (!generatedLink) {
      return;
    }
    try {
      await navigator.clipboard.writeText(generatedLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err: unknown) {
      console.error('Failed to copy link:', err);
      setPageError('Kon link niet kopiëren');
    }
  }, [generatedLink, setPageError]);

  return {
    isPaymentModalOpen,
    paymentAmount,
    paymentDescription,
    paymentProvider,
    generatedLink,
    isSubmittingPayment,
    linkCopied,
    copiedPaymentId,
    openPaymentModal,
    closePaymentModal,
    handleAddPayment,
    copyPaymentLinkToClipboard,
    copyLinkToClipboard,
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
  customDeadlineUnit: 'dagen' | 'uur';
  isSendingReminder: boolean;
  handleResendCompletionEmail: () => Promise<void>;
  handleSendPaymentReminder: () => Promise<void>;
  closeReminderModal: () => void;
  setIsPaymentReminderModalOpen: (v: boolean) => void;
  setSelectedDeadline: (v: string) => void;
  setCustomDeadlineValue: (v: string) => void;
  setCustomDeadlineUnit: (v: 'dagen' | 'uur') => void;
}

interface UseBookingActionsParams {
  bookingId: string;
  bookingDetail: BookingDetail | null;
  loadCompletionToken: () => Promise<void>;
}

function useBookingActions({
  bookingId,
  bookingDetail,
  loadCompletionToken,
}: UseBookingActionsParams): BookingActionsState {
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [resendMessage, setResendMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [isPaymentReminderModalOpen, setIsPaymentReminderModalOpen] = useState(false);
  const [selectedDeadline, setSelectedDeadline] = useState<string>('48 uur');
  const [customDeadlineValue, setCustomDeadlineValue] = useState<string>('');
  const [customDeadlineUnit, setCustomDeadlineUnit] = useState<'dagen' | 'uur'>('dagen');
  const [isSendingReminder, setIsSendingReminder] = useState(false);

  const handleResendCompletionEmail = useCallback(async () => {
    setIsResendingEmail(true);
    setResendMessage(null);
    try {
      const result = await resendBookingCompletionEmail(bookingId);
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
    } finally {
      setIsResendingEmail(false);
    }
  }, [bookingId, loadCompletionToken]);

  const handleSendPaymentReminder = useCallback(async () => {
    if (!bookingDetail?.booking) {
      return;
    }
    setIsSendingReminder(true);
    setResendMessage(null);
    try {
      const deadlineString =
        selectedDeadline === 'Anders' && customDeadlineValue && customDeadlineUnit
          ? `${customDeadlineValue} ${customDeadlineUnit}`
          : selectedDeadline;
      const result = await sendManualPaymentReminder(bookingId, deadlineString);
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
    } catch (err: unknown) {
      console.error('Error sending payment reminder:', err);
      setResendMessage({
        type: 'error',
        text: 'Er is een fout opgetreden bij het versturen van de betalingsherinnering.',
      });
      setTimeout(() => setResendMessage(null), 5000);
    } finally {
      setIsSendingReminder(false);
    }
  }, [bookingDetail, bookingId, selectedDeadline, customDeadlineValue, customDeadlineUnit]);

  const closeReminderModal = useCallback(() => {
    setIsPaymentReminderModalOpen(false);
    setSelectedDeadline('48 uur');
    setCustomDeadlineValue('');
    setCustomDeadlineUnit('dagen');
  }, []);

  return {
    isResendingEmail,
    resendMessage,
    isPaymentReminderModalOpen,
    selectedDeadline,
    customDeadlineValue,
    customDeadlineUnit,
    isSendingReminder,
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
                {getPaymentStatusText(booking.payment_status)}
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
      <div className="flex gap-3">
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

// --- Main page component ---

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<UserWithOrganization | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);

  const bookingId = params.id as string;

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        const { userService } = await import('@/lib/database');
        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        setUser(userData);
      } catch (err: unknown) {
        console.error('Error fetching user:', err);
        router.push('/login');
      }
    };
    fetchUser();
  }, [router]);

  const {
    bookingDetail,
    loading,
    pageError,
    invoices,
    completionToken,
    loadBookingDetail,
    loadInvoices,
    loadCompletionToken,
    setPageError,
  } = useBookingLoader(bookingId, user?.organization_id);

  const paymentModal = usePaymentModal({ bookingDetail, loadBookingDetail, setPageError });

  const bookingActions = useBookingActions({ bookingId, bookingDetail, loadCompletionToken });

  if (loading) {
    return <LoadingScreen />;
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
          <PageTitle title={`Boeking #${booking.booking_number}`} className="mb-0" />
        </div>

        <MainBookerCard booking={booking} />

        <TripCard trip={booking.trip} />

        <ProductsCard booking={booking} />

        <PaymentsCard
          booking={booking}
          copiedPaymentId={paymentModal.copiedPaymentId}
          onCopyLink={paymentModal.copyPaymentLinkToClipboard}
          onAddPayment={paymentModal.openPaymentModal}
        />

        <PilgrimsCard
          pilgrims={booking.pilgrims}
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

        <BookingNotesSection
          bookingId={bookingId}
          notes={booking.notes ?? []}
          onNotesChange={loadBookingDetail}
        />

        <BeheerCard
          booking={booking}
          completionToken={completionToken}
          isResendingEmail={bookingActions.isResendingEmail}
          resendMessage={bookingActions.resendMessage}
          outstandingForBalance={outstandingForBalance}
          onResendEmail={bookingActions.handleResendCompletionEmail}
          onOpenReminderModal={() => bookingActions.setIsPaymentReminderModalOpen(true)}
          onOpenCancelModal={() => setIsCancelModalOpen(true)}
        />
      </div>

      <CancelBookingModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        bookingId={bookingId}
        bookingNumber={booking.booking_number}
        onSuccess={() => {
          loadBookingDetail();
          loadInvoices();
        }}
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
        linkCopied={paymentModal.linkCopied}
        error={pageError}
        paymentAmount={paymentModal.paymentAmount}
        paymentDescription={paymentModal.paymentDescription}
        paymentProvider={paymentModal.paymentProvider}
        isSubmittingPayment={paymentModal.isSubmittingPayment}
        onAmountChange={paymentModal.setPaymentAmount}
        onDescriptionChange={paymentModal.setPaymentDescription}
        onProviderChange={paymentModal.setPaymentProvider}
        onSubmit={paymentModal.handleAddPayment}
        onClose={paymentModal.closePaymentModal}
        onCopyLink={paymentModal.copyLinkToClipboard}
      />
    </div>
  );
}
