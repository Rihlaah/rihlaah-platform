'use client';

import { useCallback, useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { toJpeg } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { ArrowLeft, Download, Loader2, Mail, Printer } from 'lucide-react';

import { emailInvoiceToCustomer } from '@/lib/actions/invoice';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import SectionTitle from '@/components/layout/SectionTitle';

interface InvoiceData {
  invoice: {
    id: string;
    invoice_number: string;
    type: string;
    total_amount: number | null;
    correction_amount: number | null;
    invoice_date: string;
    created_at: string;
    updated_at: string;
  };
  booking: {
    id: string;
    booking_number: string;
    total_amount: number;
    room_selection: RoomSelectionItem[];
    extras_selection: ExtrasSelectionItem[];
    discount_amount: number | null;
    discount_code_id: string | null;
    created_at: string;
    booking_pilgrims?: Array<{
      id: string;
      person_type_label: string | null;
      preferred_roomtype: string | null;
    }>;
  };
  customer: {
    first_name: string | null;
    last_name: string | null;
    email: string | null;
    phone: string | null;
    address: string | null;
    postal_code: string | null;
    city: string | null;
  } | null;
  organization: {
    id: string;
    company_name: string;
    address: string | null;
    postal_code: string | null;
    city: string | null;
    phone: string | null;
    email: string | null;
    coc_number: string | null;
    vat_number: string | null;
    bankrekening: string | null;
  };
  branding: {
    logo_url: string | null;
    button_color: string | null;
  };
  amounts: {
    total: number;
  };
  trip: {
    id: string;
    trip_name: string;
  } | null;
  discount_code_name: string | null;
  invoice_date: string;
  original_invoice_number: string | null;
}

interface RoomSelectionItem {
  room_type_label?: string;
  quantity?: number;
  unit_price_per_person?: number;
}

interface ExtrasSelectionItem {
  name?: string;
  extra_name?: string;
  quantity?: number;
  unit_price?: number;
  price_per_person?: number;
  total_price?: number;
}

interface InvoiceLine {
  label: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface PilgrimEntry {
  person_type_label: string | null;
  preferred_roomtype: string | null;
}

interface PilgrimGroup {
  count: number;
  personTypeLabel: string;
  roomType: string;
}

type EmailMessage = { type: 'success' | 'error'; message: string };

// ─── Pure helpers ────────────────────────────────────────────────────────────

function formatAmountNl(amount: number): string {
  return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(amount);
}

function formatCurrencyForInvoice(amount: number, isCreditNote: boolean): string {
  const displayAmount = isCreditNote ? -Math.abs(amount) : amount;
  return formatAmountNl(displayAmount);
}

function formatPositive(val: number): string {
  return formatAmountNl(Math.abs(val));
}

function formatNegative(val: number): string {
  return formatAmountNl(-Math.abs(val));
}

function singularizePersonType(label: string): string {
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

function isBabyPilgrim(personTypeLabel: string, roomType: string): boolean {
  if (roomType) {
    return false;
  }
  const lower = personTypeLabel.toLowerCase();
  return lower.includes('baby');
}

function groupPilgrims(pilgrims: PilgrimEntry[]): {
  grouped: Map<string, PilgrimGroup>;
  babyCount: number;
} {
  const grouped = new Map<string, PilgrimGroup>();
  let babyCount = 0;

  for (const pilgrim of pilgrims) {
    const personTypeLabel = pilgrim.person_type_label ?? 'Volwassenen';
    const roomType = pilgrim.preferred_roomtype ?? '';

    if (isBabyPilgrim(personTypeLabel, roomType)) {
      babyCount++;
      continue;
    }
    if (!roomType) {
      continue;
    }

    const key = `${personTypeLabel}|${roomType}`;
    const existing = grouped.get(key);
    if (existing) {
      existing.count++;
    } else {
      grouped.set(key, { count: 1, personTypeLabel, roomType });
    }
  }

  return { grouped, babyCount };
}

function buildLinesFromGroups(
  grouped: Map<string, PilgrimGroup>,
  roomSelection: RoomSelectionItem[],
): InvoiceLine[] {
  const lines: InvoiceLine[] = [];

  grouped.forEach((group) => {
    const roomItem = roomSelection.find((room) => room.room_type_label === group.roomType);
    const unitPrice = roomItem?.unit_price_per_person ?? 0;
    const displayType = singularizePersonType(group.personTypeLabel);
    lines.push({
      label: `${displayType} - ${group.roomType}`,
      quantity: group.count,
      unitPrice,
      total: group.count * unitPrice,
    });
  });

  return lines;
}

function generateInvoiceLinesFromPilgrims(
  bookingPilgrims: PilgrimEntry[] | undefined,
  roomSelection: RoomSelectionItem[] | undefined,
): InvoiceLine[] {
  if (!bookingPilgrims || bookingPilgrims.length === 0) {
    return [];
  }

  const { grouped, babyCount } = groupPilgrims(bookingPilgrims);
  const lines = buildLinesFromGroups(grouped, roomSelection ?? []);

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

function extractRgbComponents(computedColor: string): string | null {
  const rgbMatch = computedColor.match(/\d+/g);
  if (!rgbMatch || rgbMatch.length < 3) {
    return null;
  }
  const red = parseInt(rgbMatch[0]).toString(16).padStart(2, '0');
  const green = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
  const blue = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
  return `#${red}${green}${blue}`;
}

function computeHexFromCssColor(color: string): string {
  const tempDiv = document.createElement('div');
  tempDiv.style.position = 'absolute';
  tempDiv.style.visibility = 'hidden';
  tempDiv.style.color = color;
  document.body.appendChild(tempDiv);
  void tempDiv.offsetHeight;
  const computedColor = window.getComputedStyle(tempDiv).color;
  document.body.removeChild(tempDiv);
  return extractRgbComponents(computedColor) ?? '#b38944';
}

function convertColorToHex(color: string | null): string {
  if (!color) {
    return '#b38944';
  }
  if (color.startsWith('#')) {
    return color;
  }
  try {
    return computeHexFromCssColor(color);
  } catch {
    return '#b38944';
  }
}

async function generateInvoicePDF(elementId: string): Promise<jsPDF> {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error('Factuur element niet gevonden');
  }

  const dataUrl = await toJpeg(element, {
    quality: 0.85,
    pixelRatio: 1.5,
    backgroundColor: '#ffffff',
  });

  const img = new window.Image();
  img.src = dataUrl;
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
  });

  const pdf = new jsPDF('p', 'mm', 'a4');
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();

  const imgProps = pdf.getImageProperties(dataUrl);
  const widthRatio = pdfWidth / imgProps.width;
  const heightRatio = pdfHeight / imgProps.height;
  const ratio = Math.min(widthRatio, heightRatio);

  const finalWidth = imgProps.width * ratio;
  const finalHeight = imgProps.height * ratio;
  const imgX = (pdfWidth - finalWidth) / 2;

  pdf.addImage(dataUrl, 'JPEG', imgX, 0, finalWidth, finalHeight);

  return pdf;
}

async function printInvoicePDF(): Promise<void> {
  document.body.style.cursor = 'wait';
  try {
    const pdf = await generateInvoicePDF('invoice-paper');
    pdf.autoPrint();
    const blob = pdf.output('bloburl');
    window.open(blob, '_blank');
  } finally {
    document.body.style.cursor = 'default';
  }
}

async function downloadInvoicePDF(invoiceNumber: string): Promise<void> {
  document.body.style.cursor = 'wait';
  try {
    const pdf = await generateInvoicePDF('invoice-paper');
    pdf.save(`factuur-${invoiceNumber}.pdf`);
  } finally {
    document.body.style.cursor = 'default';
  }
}

async function buildPdfBase64(): Promise<string> {
  const pdf = await generateInvoicePDF('invoice-paper');
  const pdfBlob = pdf.output('blob');
  const arrayBuffer = await pdfBlob.arrayBuffer();
  return Buffer.from(arrayBuffer).toString('base64');
}

// ─── Sub-components ───────────────────────────────────────────────────────────

interface OrganizationAddressProps {
  organization: InvoiceData['organization'];
}

function OrganizationAddress({ organization }: OrganizationAddressProps) {
  return (
    <div className="space-y-1 text-base text-gray-600">
      {organization.address && <div>{organization.address}</div>}
      {organization.postal_code && organization.city && (
        <div>
          {organization.postal_code} {organization.city}
        </div>
      )}
      {organization.coc_number && <div>KvK nr: {organization.coc_number}</div>}
      {organization.vat_number && <div>BTW-nr: {organization.vat_number}</div>}
      {organization.bankrekening && <div>Bank: {organization.bankrekening}</div>}
    </div>
  );
}

interface CustomerAddressProps {
  customer: NonNullable<InvoiceData['customer']>;
}

function CustomerAddress({ customer }: CustomerAddressProps) {
  const hasPostalOrCity = customer.postal_code || customer.city;
  const separator = customer.postal_code && customer.city ? ' ' : '';
  return (
    <div className="text-base text-gray-600">
      {customer.first_name && customer.last_name && (
        <div>
          {customer.first_name} {customer.last_name}
        </div>
      )}
      {customer.address && <div>{customer.address}</div>}
      {hasPostalOrCity && (
        <div>
          {customer.postal_code}
          {separator}
          {customer.city}
        </div>
      )}
      {customer.email && <div>{customer.email}</div>}
      {customer.phone && <div>{customer.phone}</div>}
    </div>
  );
}

interface InvoiceLineRowProps {
  label: string;
  quantity: number;
  unitPrice: string;
  total: string;
  rowKey: string;
}

function InvoiceLineRow({ label, quantity, unitPrice, total, rowKey }: InvoiceLineRowProps) {
  return (
    <tr key={rowKey} className="border-b border-gray-100">
      <td className="px-4 py-4 text-gray-900">{label}</td>
      <td className="px-4 py-4 text-center text-gray-900">{quantity}</td>
      <td className="px-4 py-4 text-right text-gray-900">{unitPrice}</td>
      <td className="px-4 py-4 text-right font-medium text-gray-900">{total}</td>
    </tr>
  );
}

interface PilgrimInvoiceLinesProps {
  invoiceData: InvoiceData;
  formatCurrency: (amount: number) => string;
}

function PilgrimInvoiceLines({ invoiceData, formatCurrency }: PilgrimInvoiceLinesProps) {
  const hasPilgrims =
    invoiceData.booking.booking_pilgrims && invoiceData.booking.booking_pilgrims.length > 0;

  if (hasPilgrims) {
    const lines = generateInvoiceLinesFromPilgrims(
      invoiceData.booking.booking_pilgrims,
      invoiceData.booking.room_selection,
    );
    if (lines.length > 0) {
      return (
        <>
          {lines.map((line, index) => (
            <InvoiceLineRow
              key={`room-${index}`}
              rowKey={`room-${index}`}
              label={line.label}
              quantity={line.quantity}
              unitPrice={formatCurrency(line.unitPrice)}
              total={formatCurrency(line.total)}
            />
          ))}
        </>
      );
    }
  }

  return (
    <>
      {invoiceData.booking.room_selection.map((room, index) => {
        const roomTypeLabel = room.room_type_label ?? 'Kamer';
        const quantity = room.quantity ?? 1;
        const unitPrice = room.unit_price_per_person ?? 0;
        const tripName = invoiceData.trip?.trip_name;
        const productName = tripName ? `${tripName} - ${roomTypeLabel}` : roomTypeLabel;
        return (
          <InvoiceLineRow
            key={`room-${index}`}
            rowKey={`room-${index}`}
            label={productName}
            quantity={quantity}
            unitPrice={formatCurrency(unitPrice)}
            total={formatCurrency(quantity * unitPrice)}
          />
        );
      })}
    </>
  );
}

interface ExtrasLinesProps {
  extras: ExtrasSelectionItem[];
  formatCurrency: (amount: number) => string;
}

function ExtrasLines({ extras, formatCurrency }: ExtrasLinesProps) {
  return (
    <>
      {extras.map((extra, index) => {
        const extraName = extra.name ?? extra.extra_name ?? 'Extra';
        const quantity = extra.quantity ?? 1;
        const unitPrice = extra.unit_price ?? extra.price_per_person ?? 0;
        const total = extra.total_price ?? quantity * unitPrice;
        return (
          <InvoiceLineRow
            key={`extra-${index}`}
            rowKey={`extra-${index}`}
            label={extraName}
            quantity={quantity}
            unitPrice={formatCurrency(unitPrice)}
            total={formatCurrency(total)}
          />
        );
      })}
    </>
  );
}

interface DiscountLineProps {
  invoiceData: InvoiceData;
  formatCurrency: (amount: number) => string;
}

function DiscountLine({ invoiceData, formatCurrency }: DiscountLineProps) {
  const discountAmount = invoiceData.booking.discount_amount;
  if (!discountAmount || discountAmount <= 0) {
    return null;
  }

  const isCreditNote = invoiceData.invoice.type === 'credit_note';
  const displayAmount = isCreditNote ? discountAmount : -discountAmount;
  const label = invoiceData.discount_code_name
    ? `Korting: ${invoiceData.discount_code_name}`
    : 'Korting';

  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-4 text-gray-900">{label}</td>
      <td className="px-4 py-4 text-center text-gray-900">1</td>
      <td className="px-4 py-4 text-right text-gray-900">{formatCurrency(displayAmount)}</td>
      <td className="px-4 py-4 text-right font-medium text-gray-900">
        {formatCurrency(displayAmount)}
      </td>
    </tr>
  );
}

interface CreditNoteTableBodyProps {
  invoiceData: InvoiceData;
}

function CreditNoteTableBody({ invoiceData }: CreditNoteTableBodyProps) {
  const totalAmount = invoiceData.invoice.total_amount ?? 0;
  const correctionAmount = invoiceData.invoice.correction_amount ?? 0;

  return (
    <>
      <tr className="border-b border-gray-100">
        <td className="px-4 py-4 text-gray-900">
          Creditering factuur{' '}
          {invoiceData.original_invoice_number ?? invoiceData.booking.booking_number}
        </td>
        <td className="px-4 py-4 text-center text-gray-900">1</td>
        <td className="px-4 py-4 text-right text-gray-900">
          {formatNegative(Math.abs(totalAmount))}
        </td>
        <td className="px-4 py-4 text-right font-medium text-gray-900">
          {formatNegative(Math.abs(totalAmount))}
        </td>
      </tr>
      {correctionAmount > 0 && (
        <tr className="border-b border-gray-100">
          <td className="px-4 py-4 text-gray-900">Ingehouden annuleringskosten</td>
          <td className="px-4 py-4 text-center text-gray-900">1</td>
          <td className="px-4 py-4 text-right text-gray-900">{formatPositive(correctionAmount)}</td>
          <td className="px-4 py-4 text-right font-medium text-gray-900">
            {formatPositive(correctionAmount)}
          </td>
        </tr>
      )}
    </>
  );
}

interface InvoiceTableBodyProps {
  invoiceData: InvoiceData;
  formatCurrency: (amount: number) => string;
}

function InvoiceTableBody({ invoiceData, formatCurrency }: InvoiceTableBodyProps) {
  return (
    <>
      <PilgrimInvoiceLines invoiceData={invoiceData} formatCurrency={formatCurrency} />
      <ExtrasLines extras={invoiceData.booking.extras_selection} formatCurrency={formatCurrency} />
      <DiscountLine invoiceData={invoiceData} formatCurrency={formatCurrency} />
    </>
  );
}

interface EmailMessageBannerProps {
  emailMessage: EmailMessage | null;
}

function EmailMessageBanner({ emailMessage }: EmailMessageBannerProps) {
  if (!emailMessage) {
    return null;
  }
  const colorClass =
    emailMessage.type === 'success' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800';
  return <div className={`mb-4 rounded-lg p-3 text-sm ${colorClass}`}>{emailMessage.message}</div>;
}

interface InvoiceActionsProps {
  onDownload: () => void;
  onPrint: () => void;
  onSendEmail: () => void;
  isSendingEmail: boolean;
  hasCustomerEmail: boolean;
  emailMessage: EmailMessage | null;
}

function InvoiceActions({
  onDownload,
  onPrint,
  onSendEmail,
  isSendingEmail,
  hasCustomerEmail,
  emailMessage,
}: InvoiceActionsProps) {
  const emailDisabled = isSendingEmail || !hasCustomerEmail;
  const emailButtonClass = emailDisabled
    ? 'cursor-not-allowed bg-gray-300 text-gray-500'
    : 'bg-yellow-400 text-black hover:bg-yellow-500';

  return (
    <div className="no-print lg:w-64">
      <div className="sticky top-8 rounded-lg bg-white p-6 shadow-md">
        <SectionTitle title="Acties" className="mb-4" />
        <EmailMessageBanner emailMessage={emailMessage} />
        <div className="space-y-3">
          <button
            type="button"
            onClick={onDownload}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 px-4 py-3 font-medium text-black transition-colors hover:bg-yellow-500"
          >
            <Download className="h-5 w-5" />
            Download PDF
          </button>
          <button
            type="button"
            onClick={onPrint}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 px-4 py-3 font-medium text-black transition-colors hover:bg-yellow-500"
          >
            <Printer className="h-5 w-5" />
            Print
          </button>
          <button
            type="button"
            onClick={onSendEmail}
            disabled={emailDisabled}
            className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 font-medium transition-colors ${emailButtonClass}`}
            title={!hasCustomerEmail ? 'Klant heeft geen e-mailadres' : ''}
          >
            {isSendingEmail ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Versturen...
              </>
            ) : (
              <>
                <Mail className="h-5 w-5" />
                Verstuur naar klant
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

interface InvoicePaperHeaderProps {
  invoiceData: InvoiceData;
  invoiceTitle: string;
  buttonColor: string;
}

function InvoicePaperHeader({ invoiceData, invoiceTitle, buttonColor }: InvoicePaperHeaderProps) {
  return (
    <div className="mb-8 flex items-start justify-between print:mb-4">
      <div className="flex-1">
        {invoiceData.branding.logo_url ? (
          <div className="relative mb-4 h-40 w-96">
            <Image
              src={invoiceData.branding.logo_url}
              alt={invoiceData.organization.company_name}
              fill
              className="object-contain object-left"
            />
          </div>
        ) : (
          <h2 className="mb-2 text-2xl font-bold">{invoiceData.organization.company_name}</h2>
        )}
        <OrganizationAddress organization={invoiceData.organization} />
      </div>
      <div className="text-right">
        <h1 className="mb-4 text-3xl font-bold" style={{ color: buttonColor }}>
          {invoiceTitle}
        </h1>
        <div className="space-y-1 text-base text-gray-600">
          <div>Datum {invoiceData.invoice_date}</div>
          <div>Factuurnr {invoiceData.invoice.invoice_number}</div>
          <div>Boekingnr {invoiceData.booking.booking_number}</div>
        </div>
      </div>
    </div>
  );
}

interface InvoiceTotalsProps {
  invoiceData: InvoiceData;
  isCreditNote: boolean;
  formatCurrency: (amount: number) => string;
}

function InvoiceTotals({ invoiceData, isCreditNote, formatCurrency }: InvoiceTotalsProps) {
  const creditTotal = formatNegative(
    Math.abs(invoiceData.invoice.total_amount ?? 0) - (invoiceData.invoice.correction_amount ?? 0),
  );
  const invoiceTotal = formatCurrency(invoiceData.amounts.total);

  return (
    <div className="mb-8 flex justify-end print:mb-4">
      <div className="w-64">
        <div className="flex justify-between text-lg font-bold text-gray-900">
          <span>Totaalprijs</span>
          <span>{isCreditNote ? creditTotal : invoiceTotal}</span>
        </div>
      </div>
    </div>
  );
}

interface InvoicePaperFooterProps {
  invoiceData: InvoiceData;
  isCreditNote: boolean;
  documentLabel: string;
  buttonColor: string;
}

function InvoicePaperFooter({
  invoiceData,
  isCreditNote,
  documentLabel,
  buttonColor,
}: InvoicePaperFooterProps) {
  return (
    <div className="space-y-2 text-center text-base text-gray-600">
      <div className="mb-4 text-sm text-gray-500 italic">
        Op deze {documentLabel} is de Btw-regeling reisbureaus van toepassing.
      </div>
      {invoiceData.organization.email && (
        <div>
          Voor vragen over deze {documentLabel} kunt u contact opnemen via{' '}
          {invoiceData.organization.email}.
        </div>
      )}
      {!isCreditNote && (
        <div className="mt-6 text-4xl font-medium" style={{ color: buttonColor }}>
          اللَّهُمَّ تَقَبَّلْ عُمْرَتَكُم وَاسْتَجِب دُعَاءَكُم
        </div>
      )}
    </div>
  );
}

// ─── Page component ───────────────────────────────────────────────────────────

export default function InvoicePage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params.id as string;

  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [isSendingEmail, startEmailTransition] = useTransition();
  const [emailMessage, setEmailMessage] = useState<EmailMessage | null>(null);

  const loadInvoiceData = useCallback(async () => {
    try {
      setLoading(true);
      setPageError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      const searchParams = new URLSearchParams(window.location.search);
      const invoiceId = searchParams.get('invoice_id');
      const url = invoiceId
        ? `/api/organizer/bookings/${bookingId}/invoice?invoice_id=${invoiceId}`
        : `/api/organizer/bookings/${bookingId}/invoice`;

      const organizationId = getCurrentOrganizationId();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      };
      if (organizationId) {
        headers['X-Organization-Id'] = organizationId;
      }
      const response = await fetch(url, { headers });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
      }

      const data: InvoiceData = await response.json();
      setInvoiceData(data);
    } catch (err: unknown) {
      console.error('Error loading invoice data:', err);
      const message =
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het laden van de factuur';
      setPageError(message);
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
        }
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      }
    };
    getUser();
  }, [router]);

  useEffect(() => {
    loadInvoiceData();
  }, [loadInvoiceData]);

  const handlePrint = useCallback(async () => {
    try {
      await printInvoicePDF();
    } catch (err: unknown) {
      console.error('Print error:', err);
      alert('Kon afdrukvoorbeeld niet laden.');
    }
  }, []);

  const handleDownloadPDF = useCallback(async () => {
    const invoiceNumber = invoiceData?.invoice.invoice_number ?? 'concept';
    try {
      await downloadInvoicePDF(invoiceNumber);
    } catch (err: unknown) {
      console.error('Fout bij genereren PDF:', err);
      alert('Het is niet gelukt de PDF te genereren. Probeer het opnieuw.');
    }
  }, [invoiceData]);

  const handleSendEmail = useCallback(async () => {
    if (!invoiceData) {
      return;
    }
    if (!invoiceData.customer?.email) {
      setEmailMessage({ type: 'error', message: 'Hoofdboeker heeft geen e-mailadres.' });
      return;
    }

    setEmailMessage(null);

    startEmailTransition(async () => {
      try {
        const base64 = await buildPdfBase64();
        const result = await emailInvoiceToCustomer(bookingId, invoiceData.invoice.id, base64);
        setEmailMessage({
          type: result.success ? 'success' : 'error',
          message: result.message,
        });
      } catch (err: unknown) {
        console.error('Error sending invoice email:', err);
        setEmailMessage({ type: 'error', message: 'Er is een fout opgetreden bij het versturen.' });
      }
    });
  }, [bookingId, invoiceData, startEmailTransition]);

  const formatCurrency = useCallback(
    (amount: number): string => {
      const isCreditNote = invoiceData?.invoice.type === 'credit_note';
      return formatCurrencyForInvoice(amount, isCreditNote ?? false);
    },
    [invoiceData],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">Laden...</div>
        </div>
      </div>
    );
  }

  if (pageError || !invoiceData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">{pageError ?? 'Factuur niet gevonden'}</div>
        </div>
      </div>
    );
  }

  const buttonColor = convertColorToHex(invoiceData.branding.button_color);
  const isCreditNote = invoiceData.invoice.type === 'credit_note';
  const invoiceTitle = isCreditNote ? 'CREDITNOTA' : 'FACTUUR';
  const documentLabel = isCreditNote ? 'creditnota' : 'factuur';

  return (
    <div className="min-h-screen bg-gray-50 print:bg-white">
      <div className="print:hidden">
        <OrganizerHeader />
      </div>

      <div className="container mx-auto px-4 py-8 print:m-0 print:w-full print:max-w-none print:p-0">
        <button
          type="button"
          onClick={() => router.push(`/dashboard/organisator/boekingen/${bookingId}`)}
          className="no-print mb-6 flex items-center gap-2 text-gray-600 transition-colors hover:text-gray-900"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Terug naar boeking</span>
        </button>

        <div className="flex flex-col gap-8 lg:flex-row">
          <div className="flex-1">
            <div
              id="invoice-paper"
              className="flex flex-col justify-between rounded-lg bg-white p-12 shadow-xl"
              style={{ maxWidth: '210mm', minHeight: '297mm', margin: '0 auto' }}
            >
              <div>
                <InvoicePaperHeader
                  invoiceData={invoiceData}
                  invoiceTitle={invoiceTitle}
                  buttonColor={buttonColor}
                />

                {invoiceData.customer && (
                  <div className="mb-8 print:mb-4">
                    <h3 className="mb-2 text-base font-semibold text-gray-700">Aan</h3>
                    <CustomerAddress customer={invoiceData.customer} />
                  </div>
                )}

                <div className="mb-8 print:mb-4">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b" style={{ borderBottomColor: buttonColor }}>
                        <th className="px-4 py-3 text-left text-base font-medium text-gray-500">
                          Product
                        </th>
                        <th className="px-4 py-3 text-center text-base font-medium text-gray-500">
                          Aantal
                        </th>
                        <th className="px-4 py-3 text-right text-base font-medium text-gray-500">
                          Prijs
                        </th>
                        <th className="px-4 py-3 text-right text-base font-medium text-gray-500">
                          Totaal
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {isCreditNote ? (
                        <CreditNoteTableBody invoiceData={invoiceData} />
                      ) : (
                        <InvoiceTableBody
                          invoiceData={invoiceData}
                          formatCurrency={formatCurrency}
                        />
                      )}
                    </tbody>
                  </table>
                </div>

                <InvoiceTotals
                  invoiceData={invoiceData}
                  isCreditNote={isCreditNote}
                  formatCurrency={formatCurrency}
                />
              </div>

              <InvoicePaperFooter
                invoiceData={invoiceData}
                isCreditNote={isCreditNote}
                documentLabel={documentLabel}
                buttonColor={buttonColor}
              />
            </div>
          </div>

          <InvoiceActions
            onDownload={handleDownloadPDF}
            onPrint={handlePrint}
            onSendEmail={handleSendEmail}
            isSendingEmail={isSendingEmail}
            hasCustomerEmail={!!invoiceData.customer?.email}
            emailMessage={emailMessage}
          />
        </div>
      </div>
    </div>
  );
}
