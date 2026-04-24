'use client';

import { useEffect, useState, useTransition } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { ArrowLeft, Download, Loader2, Mail, Printer } from 'lucide-react';

import { emailInvoiceToCustomer } from '@/lib/actions/invoice';
import { supabase } from '@/lib/supabase/client';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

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
    room_selection: any[];
    extras_selection: any[];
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
  organisation: {
    id: string;
    bedrijfsnaam: string;
    adres: string | null;
    postcode: string | null;
    plaats: string | null;
    telefoon: string | null;
    email: string | null;
    kvk_nummer: string | null;
    btw_nummer: string | null;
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
    reisnaam: string;
  } | null;
  discount_code_name: string | null;
  invoice_date: string;
  original_invoice_number: string | null;
}

export default function InvoicePage() {
  const params = useParams();
  const router = useRouter();
  const bookingId = params.id as string;

  const [user, setUser] = useState<any>(null);
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSendingEmail, startEmailTransition] = useTransition();
  const [emailMessage, setEmailMessage] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        setUser(authUser);
      } catch (error) {
        console.error('Error getting user:', error);
        router.push('/login');
      }
    };
    getUser();
  }, [router]);

  useEffect(() => {
    if (user) {
      loadInvoiceData();
    }
  }, [user, bookingId]);

  const loadInvoiceData = async () => {
    try {
      setLoading(true);
      setError(null);

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get invoice_id from query params if present
      const searchParams = new URLSearchParams(window.location.search);
      const invoiceId = searchParams.get('invoice_id');
      const url = invoiceId
        ? `/api/organizer/bookings/${bookingId}/invoice?invoice_id=${invoiceId}`
        : `/api/organizer/bookings/${bookingId}/invoice`;

      const response = await fetch(url, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      setInvoiceData(data);
    } catch (error: any) {
      console.error('Error loading invoice data:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de factuur');
    } finally {
      setLoading(false);
    }
  };

  // Helper functie: Genereer PDF van het invoice element
  const generateInvoicePDF = async (elementId: string): Promise<jsPDF> => {
    const element = document.getElementById(elementId);
    if (!element) {
      throw new Error('Factuur element niet gevonden');
    }

    // 1. HTML2Canvas: Maak het canvas met scale: 2 voor kwaliteit
    const dataUrl = await toPng(element, {
      quality: 0.95,
      pixelRatio: 2, // Scale: 2 voor scherpe tekst (retina support)
      backgroundColor: '#ffffff', // Zorgt voor witte achtergrond, voorkomt transparantie issues
    });

    // 2. Maak een Image object om de canvas dimensies te krijgen
    // Gebruik window.Image() om conflicten met Next.js Image component te voorkomen
    const img = new window.Image();
    img.src = dataUrl;

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    // 3. Initialiseer PDF eerst om getImageProperties te kunnen gebruiken
    const pdf = new jsPDF('p', 'mm', 'a4');
    const pdfWidth = pdf.internal.pageSize.getWidth(); // A4 breedte in mm (210)
    const pdfHeight = pdf.internal.pageSize.getHeight(); // A4 hoogte in mm (297)

    // 4. Berekening (De Fix): Scale to Fit Single Page
    // Gebruik getImageProperties om de afbeelding dimensies te krijgen in de juiste eenheden
    const imgProps = pdf.getImageProperties(dataUrl);
    const imgWidth = imgProps.width;
    const imgHeight = imgProps.height;

    // Bereken de verhoudingen: gebruik de kleinste ratio zodat de afbeelding altijd past
    // Dit garandeert dat de afbeelding zowel in breedte als hoogte binnen A4 past
    const widthRatio = pdfWidth / imgWidth;
    const heightRatio = pdfHeight / imgHeight;
    const ratio = Math.min(widthRatio, heightRatio);

    // Bereken de nieuwe afmetingen (in dezelfde eenheden als imgProps)
    const finalWidth = imgWidth * ratio;
    const finalHeight = imgHeight * ratio;

    // 5. Positionering: Start bovenaan, centreer horizontaal
    const imgX = (pdfWidth - finalWidth) / 2;
    const imgY = 0; // Start bovenaan

    // 6. Generatie: Voeg afbeelding toe aan PDF
    pdf.addImage(dataUrl, 'PNG', imgX, imgY, finalWidth, finalHeight);

    return pdf;
  };

  const handlePrint = async () => {
    try {
      document.body.style.cursor = 'wait';

      // 1. Genereer exact dezelfde PDF als bij download
      const pdf = await generateInvoicePDF('invoice-paper');

      // 2. Stel de PDF in op "Auto Print"
      pdf.autoPrint();

      // 3. Maak een Blob URL en open deze in een nieuw venster (dit triggert de print dialoog)
      const blob = pdf.output('bloburl');
      window.open(blob, '_blank');
    } catch (error) {
      console.error('Print error:', error);
      alert('Kon afdrukvoorbeeld niet laden.');
    } finally {
      document.body.style.cursor = 'default';
    }
  };

  const handleDownloadPDF = async () => {
    try {
      document.body.style.cursor = 'wait';
      const pdf = await generateInvoicePDF('invoice-paper');
      pdf.save(`factuur-${invoiceData?.invoice.invoice_number || 'concept'}.pdf`);
    } catch (error) {
      console.error('Fout bij genereren PDF:', error);
      alert('Het is niet gelukt de PDF te genereren. Probeer het opnieuw.');
    } finally {
      document.body.style.cursor = 'default';
    }
  };

  const handleSendEmail = async () => {
    if (!invoiceData) {
      return;
    }

    // Check if customer has email
    if (!invoiceData.customer?.email) {
      setEmailMessage({ type: 'error', message: 'Hoofdboeker heeft geen e-mailadres.' });
      return;
    }

    setEmailMessage(null);

    startEmailTransition(async () => {
      try {
        // Generate PDF
        const pdf = await generateInvoicePDF('invoice-paper');

        // Convert PDF to base64
        const pdfBlob = pdf.output('blob');
        const arrayBuffer = await pdfBlob.arrayBuffer();
        const base64 = Buffer.from(arrayBuffer).toString('base64');

        // Send to server action
        const result = await emailInvoiceToCustomer(bookingId, invoiceData.invoice.id, base64);

        if (result.success) {
          setEmailMessage({ type: 'success', message: result.message });
        } else {
          setEmailMessage({ type: 'error', message: result.message });
        }
      } catch (error: any) {
        console.error('Error sending invoice email:', error);
        setEmailMessage({ type: 'error', message: 'Er is een fout opgetreden bij het versturen.' });
      }
    });
  };

  const formatCurrency = (amount: number) => {
    const isCreditNote = invoiceData?.invoice.type === 'credit_note';
    const displayAmount = isCreditNote ? -Math.abs(amount) : amount;
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(displayAmount);
  };

  // Helper functie voor positieve bedragen op creditnota (bijv. annuleringskosten)
  const formatPositive = (val: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(Math.abs(val)); // Altijd positief
  };

  // Helper functie om factuurregels te genereren op basis van booking_pilgrims
  const generateInvoiceLinesFromPilgrims = (
    bookingPilgrims:
      | Array<{ person_type_label: string | null; preferred_roomtype: string | null }>
      | undefined,
    roomSelection: any[] | undefined,
    tripName: string | null,
  ) => {
    if (!bookingPilgrims || bookingPilgrims.length === 0) {
      return [];
    }

    // Groepeer pelgrims op person_type_label + preferred_roomtype
    const grouped = new Map<string, { count: number; personTypeLabel: string; roomType: string }>();

    // Tel baby's apart (zij hebben geen preferred_roomtype)
    let babyCount = 0;

    bookingPilgrims.forEach((pilgrim) => {
      const personTypeLabel = pilgrim.person_type_label || 'Volwassenen';
      const roomType = pilgrim.preferred_roomtype || '';

      // Check of dit een baby is (geen roomtype en person_type_label bevat "Baby")
      const isBaby =
        !roomType &&
        (personTypeLabel.toLowerCase().includes('baby') ||
          personTypeLabel.toLowerCase().includes("baby's"));

      if (isBaby) {
        babyCount++;
        return; // Skip verder verwerken, baby's worden apart toegevoegd
      }

      if (!roomType) {
        return;
      } // Skip andere pelgrims zonder roomtype

      const key = `${personTypeLabel}|${roomType}`;
      const existing = grouped.get(key);

      if (existing) {
        existing.count++;
      } else {
        grouped.set(key, {
          count: 1,
          personTypeLabel,
          roomType,
        });
      }
    });

    // Converteer naar array en genereer factuurregels
    const invoiceLines: Array<{
      label: string;
      quantity: number;
      unitPrice: number;
      total: number;
    }> = [];

    grouped.forEach((group) => {
      // Zoek de prijs uit room_selection op basis van room_type_label
      const roomSelectionItem = roomSelection?.find(
        (room: any) => room.room_type_label === group.roomType,
      );

      const unitPrice = roomSelectionItem?.unit_price_per_person || 0;

      // Converteer person_type_label van meervoud naar enkelvoud voor weergave
      let displayPersonType = group.personTypeLabel;
      if (displayPersonType === 'Volwassenen') {
        displayPersonType = 'Volwassene';
      } else if (displayPersonType === 'Kinderen') {
        displayPersonType = 'Kind';
      } else if (displayPersonType.endsWith('en')) {
        displayPersonType = displayPersonType.slice(0, -2);
      }

      const label = tripName
        ? `${displayPersonType} - ${group.roomType}`
        : `${displayPersonType} - ${group.roomType}`;

      invoiceLines.push({
        label,
        quantity: group.count,
        unitPrice,
        total: group.count * unitPrice,
      });
    });

    // Voeg baby's toe als aparte regel (prijs is €0 omdat baby's geen kamer nodig hebben)
    if (babyCount > 0) {
      invoiceLines.push({
        label: 'Baby (op kamer bij ouders)',
        quantity: babyCount,
        unitPrice: 0, // Baby's hebben geen prijs (of kunnen later worden aangepast)
        total: 0,
      });
    }

    return invoiceLines;
  };

  // Helper functie voor negatieve bedragen op creditnota (dwingt negatief getal af)
  const formatNegative = (val: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(-Math.abs(val)); // Altijd negatief
  };

  // Convert color to hex format for PDF compatibility
  const convertColorToHex = (color: string | null): string => {
    if (!color) {
      return '#b38944';
    }

    // If already hex, return as is
    if (color.startsWith('#')) {
      return color;
    }

    // If it's a modern color function (lab, oklab, etc.), convert to hex
    try {
      // Create a temporary element to compute the color
      const tempDiv = document.createElement('div');
      tempDiv.style.position = 'absolute';
      tempDiv.style.visibility = 'hidden';
      tempDiv.style.color = color;
      document.body.appendChild(tempDiv);

      // Force a reflow to ensure the style is applied
      void tempDiv.offsetHeight;

      const computedColor = window.getComputedStyle(tempDiv).color;
      document.body.removeChild(tempDiv);

      // Convert rgb/rgba to hex
      const rgbMatch = computedColor.match(/\d+/g);
      if (rgbMatch && rgbMatch.length >= 3) {
        const r = parseInt(rgbMatch[0]).toString(16).padStart(2, '0');
        const g = parseInt(rgbMatch[1]).toString(16).padStart(2, '0');
        const b = parseInt(rgbMatch[2]).toString(16).padStart(2, '0');
        return `#${r}${g}${b}`;
      }
    } catch (e) {
      console.warn('Error converting color:', e, 'Color value:', color);
    }

    // Fallback to default
    return '#b38944';
  };

  // Convert buttonColor to hex when invoiceData is loaded
  const buttonColor = invoiceData
    ? convertColorToHex(invoiceData.branding.button_color)
    : '#b38944';

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">Laden...</div>
        </div>
      </div>
    );
  }

  if (error || !invoiceData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">{error || 'Factuur niet gevonden'}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 print:bg-white">
      <div className="print:hidden">
        <OrganisatorHeader />
      </div>

      <div className="container mx-auto px-4 py-8 print:m-0 print:w-full print:max-w-none print:p-0">
        {/* Back button */}
        <button
          onClick={() => router.push(`/dashboard/organisator/boekingen/${bookingId}`)}
          className="no-print mb-6 flex items-center gap-2 text-gray-600 transition-colors hover:text-gray-900"
        >
          <ArrowLeft className="h-5 w-5" />
          <span>Terug naar boeking</span>
        </button>

        {/* Main content with invoice and sidebar */}
        <div className="flex flex-col gap-8 lg:flex-row">
          {/* Invoice Paper */}
          <div className="flex-1">
            <div
              id="invoice-paper"
              className="flex flex-col justify-between rounded-lg bg-white p-12 shadow-xl"
              style={{
                maxWidth: '210mm',
                minHeight: '297mm',
                margin: '0 auto',
              }}
            >
              {/* Content Wrapper */}
              <div>
                {/* Header */}
                <div className="mb-8 flex items-start justify-between print:mb-4">
                  {/* Logo */}
                  <div className="flex-1">
                    {invoiceData.branding.logo_url && (
                      <div className="relative mb-4 h-40 w-96">
                        <Image
                          src={invoiceData.branding.logo_url}
                          alt={invoiceData.organisation.bedrijfsnaam}
                          fill
                          className="object-contain object-left"
                        />
                      </div>
                    )}
                    {!invoiceData.branding.logo_url && (
                      <h2 className="mb-2 text-2xl font-bold">
                        {invoiceData.organisation.bedrijfsnaam}
                      </h2>
                    )}

                    {/* Organisation Address */}
                    <div className="space-y-1 text-base text-gray-600">
                      {invoiceData.organisation.adres && (
                        <div>{invoiceData.organisation.adres}</div>
                      )}
                      {invoiceData.organisation.postcode && invoiceData.organisation.plaats && (
                        <div>
                          {invoiceData.organisation.postcode} {invoiceData.organisation.plaats}
                        </div>
                      )}
                      {invoiceData.organisation.kvk_nummer && (
                        <div>KvK nr: {invoiceData.organisation.kvk_nummer}</div>
                      )}
                      {invoiceData.organisation.btw_nummer && (
                        <div>BTW-nr: {invoiceData.organisation.btw_nummer}</div>
                      )}
                      {invoiceData.organisation.bankrekening && (
                        <div>Bank: {invoiceData.organisation.bankrekening}</div>
                      )}
                    </div>
                  </div>

                  {/* Invoice Title */}
                  <div className="text-right">
                    <h1 className="mb-4 text-3xl font-bold" style={{ color: buttonColor }}>
                      {invoiceData.invoice.type === 'credit_note' ? 'CREDITNOTA' : 'FACTUUR'}
                    </h1>
                    <div className="space-y-1 text-base text-gray-600">
                      <div>Datum {invoiceData.invoice_date}</div>
                      <div>Factuurnr {invoiceData.invoice.invoice_number}</div>
                      <div>Boekingnr {invoiceData.booking.booking_number}</div>
                    </div>
                  </div>
                </div>

                {/* Customer Info */}
                {invoiceData.customer && (
                  <div className="mb-8 print:mb-4">
                    <h3 className="mb-2 text-base font-semibold text-gray-700">Aan</h3>
                    <div className="text-base text-gray-600">
                      {invoiceData.customer.first_name && invoiceData.customer.last_name && (
                        <div>
                          {invoiceData.customer.first_name} {invoiceData.customer.last_name}
                        </div>
                      )}
                      {invoiceData.customer.address && <div>{invoiceData.customer.address}</div>}
                      {(invoiceData.customer.postal_code || invoiceData.customer.city) && (
                        <div>
                          {invoiceData.customer.postal_code}
                          {invoiceData.customer.postal_code && invoiceData.customer.city ? ' ' : ''}
                          {invoiceData.customer.city}
                        </div>
                      )}
                      {invoiceData.customer.email && <div>{invoiceData.customer.email}</div>}
                      {invoiceData.customer.phone && <div>{invoiceData.customer.phone}</div>}
                    </div>
                  </div>
                )}

                {/* Products Table */}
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
                      {invoiceData.invoice.type === 'credit_note' ? (
                        /* Credit Note: Show crediting and cancellation fees */
                        <>
                          {/* Regel 1: Creditering factuur */}
                          <tr className="border-b border-gray-100">
                            <td className="px-4 py-4 text-gray-900">
                              Creditering factuur{' '}
                              {invoiceData.original_invoice_number ||
                                invoiceData.booking.booking_number}
                            </td>
                            <td className="px-4 py-4 text-center text-gray-900">1</td>
                            <td className="px-4 py-4 text-right text-gray-900">
                              {formatNegative(Math.abs(invoiceData.invoice.total_amount || 0))}
                            </td>
                            <td className="px-4 py-4 text-right font-medium text-gray-900">
                              {formatNegative(Math.abs(invoiceData.invoice.total_amount || 0))}
                            </td>
                          </tr>
                          {/* Regel 2: Ingehouden annuleringskosten (alleen als correction_amount > 0) */}
                          {invoiceData.invoice.correction_amount &&
                          invoiceData.invoice.correction_amount > 0 ? (
                            <tr className="border-b border-gray-100">
                              <td className="px-4 py-4 text-gray-900">
                                Ingehouden annuleringskosten
                              </td>
                              <td className="px-4 py-4 text-center text-gray-900">1</td>
                              <td className="px-4 py-4 text-right text-gray-900">
                                {formatPositive(invoiceData.invoice.correction_amount)}
                              </td>
                              <td className="px-4 py-4 text-right font-medium text-gray-900">
                                {formatPositive(invoiceData.invoice.correction_amount)}
                              </td>
                            </tr>
                          ) : null}
                        </>
                      ) : (
                        /* Invoice: Original booking products */
                        <>
                          {/* Room Selections - Generated from booking_pilgrims if available, otherwise fallback to room_selection */}
                          {(() => {
                            // Try to generate from booking_pilgrims first
                            const invoiceLines =
                              invoiceData.booking.booking_pilgrims &&
                              invoiceData.booking.booking_pilgrims.length > 0
                                ? generateInvoiceLinesFromPilgrims(
                                    invoiceData.booking.booking_pilgrims,
                                    invoiceData.booking.room_selection,
                                    invoiceData.trip?.reisnaam || null,
                                  )
                                : null;

                            if (invoiceLines && invoiceLines.length > 0) {
                              // Use generated lines from booking_pilgrims
                              return invoiceLines.map((line, index) => (
                                <tr key={`room-${index}`} className="border-b border-gray-100">
                                  <td className="px-4 py-4 text-gray-900">{line.label}</td>
                                  <td className="px-4 py-4 text-center text-gray-900">
                                    {line.quantity}
                                  </td>
                                  <td className="px-4 py-4 text-right text-gray-900">
                                    {formatCurrency(line.unitPrice)}
                                  </td>
                                  <td className="px-4 py-4 text-right font-medium text-gray-900">
                                    {formatCurrency(line.total)}
                                  </td>
                                </tr>
                              ));
                            } else {
                              // Fallback to original room_selection logic
                              return (
                                invoiceData.booking.room_selection &&
                                Array.isArray(invoiceData.booking.room_selection) &&
                                invoiceData.booking.room_selection.map(
                                  (room: any, index: number) => {
                                    const roomTypeLabel = room.room_type_label || 'Kamer';
                                    const quantity = room.quantity || 1;
                                    const unitPrice = room.unit_price_per_person || 0;
                                    const total = quantity * unitPrice;

                                    // Product name: combine trip name with room type label if trip is available
                                    const productName =
                                      invoiceData.trip && invoiceData.trip.reisnaam
                                        ? `${invoiceData.trip.reisnaam} - ${roomTypeLabel}`
                                        : roomTypeLabel;

                                    return (
                                      <tr
                                        key={`room-${index}`}
                                        className="border-b border-gray-100"
                                      >
                                        <td className="px-4 py-4 text-gray-900">{productName}</td>
                                        <td className="px-4 py-4 text-center text-gray-900">
                                          {quantity}
                                        </td>
                                        <td className="px-4 py-4 text-right text-gray-900">
                                          {formatCurrency(unitPrice)}
                                        </td>
                                        <td className="px-4 py-4 text-right font-medium text-gray-900">
                                          {formatCurrency(total)}
                                        </td>
                                      </tr>
                                    );
                                  },
                                )
                              );
                            }
                          })()}

                          {/* Extras Selections */}
                          {invoiceData.booking.extras_selection &&
                            Array.isArray(invoiceData.booking.extras_selection) &&
                            invoiceData.booking.extras_selection.map(
                              (extra: any, index: number) => {
                                const extraName = extra.name || extra.extra_name || 'Extra';
                                const quantity = extra.quantity || 1;
                                const unitPrice = extra.unit_price || extra.price_per_person || 0;
                                const total = extra.total_price || quantity * unitPrice;

                                return (
                                  <tr key={`extra-${index}`} className="border-b border-gray-100">
                                    <td className="px-4 py-4 text-gray-900">{extraName}</td>
                                    <td className="px-4 py-4 text-center text-gray-900">
                                      {quantity}
                                    </td>
                                    <td className="px-4 py-4 text-right text-gray-900">
                                      {formatCurrency(unitPrice)}
                                    </td>
                                    <td className="px-4 py-4 text-right font-medium text-gray-900">
                                      {formatCurrency(total)}
                                    </td>
                                  </tr>
                                );
                              },
                            )}

                          {/* Discount Line - Only show if discount_amount > 0 */}
                          {invoiceData.booking.discount_amount &&
                            invoiceData.booking.discount_amount > 0 &&
                            (() => {
                              // For credit notes, discount should be positive (credited back)
                              // For invoices, discount should be negative (deducted)
                              const isCreditNote = invoiceData.invoice.type === 'credit_note';
                              const discountAmount = isCreditNote
                                ? invoiceData.booking.discount_amount
                                : -invoiceData.booking.discount_amount;

                              return (
                                <tr className="border-b border-gray-100">
                                  <td className="px-4 py-4 text-gray-900">
                                    {invoiceData.discount_code_name
                                      ? `Korting: ${invoiceData.discount_code_name}`
                                      : 'Korting'}
                                  </td>
                                  <td className="px-4 py-4 text-center text-gray-900">1</td>
                                  <td className="px-4 py-4 text-right text-gray-900">
                                    {formatCurrency(discountAmount)}
                                  </td>
                                  <td className="px-4 py-4 text-right font-medium text-gray-900">
                                    {formatCurrency(discountAmount)}
                                  </td>
                                </tr>
                              );
                            })()}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="mb-8 flex justify-end print:mb-4">
                  <div className="w-64">
                    <div className="flex justify-between text-lg font-bold text-gray-900">
                      <span>Totaalprijs</span>
                      <span>
                        {invoiceData.invoice.type === 'credit_note'
                          ? formatNegative(
                              Math.abs(invoiceData.invoice.total_amount || 0) -
                                (invoiceData.invoice.correction_amount || 0),
                            )
                          : formatCurrency(invoiceData.amounts.total)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="space-y-2 text-center text-base text-gray-600">
                {/* Reisbureauregeling tekst */}
                <div className="mb-4 text-sm text-gray-500 italic">
                  Op deze {invoiceData.invoice.type === 'credit_note' ? 'creditnota' : 'factuur'} is
                  de Btw-regeling reisbureaus van toepassing.
                </div>
                {invoiceData.organisation.email && (
                  <div>
                    Voor vragen over deze{' '}
                    {invoiceData.invoice.type === 'credit_note' ? 'creditnota' : 'factuur'} kunt u
                    contact opnemen via {invoiceData.organisation.email}.
                  </div>
                )}
                {/* Arabic text only for invoices, not for credit notes */}
                {invoiceData.invoice.type !== 'credit_note' && (
                  <div className="mt-6 text-4xl font-medium" style={{ color: buttonColor }}>
                    اللَّهُمَّ تَقَبَّلْ عُمْرَتَكُم وَاسْتَجِب دُعَاءَكُم
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Sidebar Actions */}
          <div className="no-print lg:w-64">
            <div className="sticky top-8 rounded-lg bg-white p-6 shadow-md">
              <SectionTitle title="Acties" className="mb-4" />

              {/* Email Message */}
              {emailMessage && (
                <div
                  className={`mb-4 rounded-lg p-3 text-sm ${
                    emailMessage.type === 'success'
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                  }`}
                >
                  {emailMessage.message}
                </div>
              )}

              <div className="space-y-3">
                <button
                  onClick={handleDownloadPDF}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 px-4 py-3 font-medium text-black transition-colors hover:bg-yellow-500"
                >
                  <Download className="h-5 w-5" />
                  Download PDF
                </button>
                <button
                  onClick={handlePrint}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-yellow-400 px-4 py-3 font-medium text-black transition-colors hover:bg-yellow-500"
                >
                  <Printer className="h-5 w-5" />
                  Print
                </button>
                <button
                  onClick={handleSendEmail}
                  disabled={isSendingEmail || !invoiceData?.customer?.email}
                  className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 font-medium transition-colors ${
                    isSendingEmail || !invoiceData?.customer?.email
                      ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                      : 'bg-yellow-400 text-black hover:bg-yellow-500'
                  }`}
                  title={!invoiceData?.customer?.email ? 'Klant heeft geen e-mailadres' : ''}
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
        </div>
      </div>
    </div>
  );
}
