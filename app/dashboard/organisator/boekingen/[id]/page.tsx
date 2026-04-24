'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';

import {
  Calendar,
  Check,
  ChevronRight,
  Copy,
  FileText,
  Link2,
  Mail,
  MoreVertical,
  Phone,
  RefreshCw,
  User,
  Wallet,
} from 'lucide-react';

import { resendBookingCompletionEmail, sendManualPaymentReminder } from '@/lib/actions/booking';
import { supabase } from '@/lib/supabase/client';
import BookingNotesSection from '@/components/ui/BookingNotesSection';
import CancelBookingModal from '@/components/modals/CancelBookingModal';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import OrganisatorHeader from '@/components/layout/OrganisatorHeader';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

interface BookingDetail {
  booking: {
    id: string;
    booking_number: string;
    created_at: string;
    total_amount: number;
    deposit_amount: number | null;
    payment_status: string;
    booking_status: string;
    room_selection: any[];
    extras_selection: any[];
    main_booker: {
      first_name: string | null;
      last_name: string | null;
      email: string | null;
      phone: string | null;
    } | null;
    trip: {
      id: string;
      reisnaam: string;
      startdatum: string;
      einddatum: string;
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
        voornaam: string | null;
        achternaam: string | null;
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

export default function BookingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [bookingDetail, setBookingDetail] = useState<BookingDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  // Payment modal state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentDescription, setPaymentDescription] = useState('Restbetaling');
  const [paymentProvider, setPaymentProvider] = useState<'cash' | 'online'>('online');
  const [generatedLink, setGeneratedLink] = useState<string | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copiedPaymentId, setCopiedPaymentId] = useState<string | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [invoices, setInvoices] = useState<
    Array<{ id: string; invoice_number: string; type: string; created_at: string }>
  >([]);
  const [completionToken, setCompletionToken] = useState<CompletionToken | null>(null);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [resendMessage, setResendMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  // Payment reminder modal state
  const [isPaymentReminderModalOpen, setIsPaymentReminderModalOpen] = useState(false);
  const [selectedDeadline, setSelectedDeadline] = useState<string>('48 uur');
  const [customDeadlineValue, setCustomDeadlineValue] = useState<string>('');
  const [customDeadlineUnit, setCustomDeadlineUnit] = useState<'dagen' | 'uur'>('dagen');
  const [isSendingReminder, setIsSendingReminder] = useState(false);

  const bookingId = params.id as string;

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
        const { userService } = await import('@/lib/database');
        const userData = await userService.getById(authUser.id);
        setUser(userData);
      } catch (error) {
        console.error('Error fetching user:', error);
        router.push('/login');
      }
    };
    getUser();
  }, [router]);

  const loadInvoices = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        return;
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/invoices`, {
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const data = await response.json();
        setInvoices(data.invoices || []);
      }
    } catch (error) {
      console.error('Error loading invoices:', error);
    }
  }, [bookingId]);

  const loadCompletionToken = useCallback(async () => {
    try {
      // Fetch the most recent completion token for this booking
      const { data: token, error } = await supabase
        .from('booking_completion_tokens')
        .select('id, token, used_at, expires_at, created_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (!error && token) {
        setCompletionToken(token);
      }
    } catch (error) {
      console.error('Error loading completion token:', error);
    }
  }, [bookingId]);

  const loadBookingDetail = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL from environment variable
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      // Call Edge Function
      const response = await fetch(
        `${cleanUrl}/functions/v1/organizer-booking-detail/${bookingId}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        },
      );

      if (!response.ok) {
        let errorMessage = 'Failed to load booking details';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      // Debug: Check if payment_link is present
      if (data?.booking?.payments) {
        console.log(
          '[BookingDetail] Payments data:',
          data.booking.payments.map((p: any) => ({
            id: p.id,
            payment_link: p.payment_link,
            has_link: !!p.payment_link,
          })),
        );
      }
      setBookingDetail(data);
    } catch (error: any) {
      console.error('Error loading booking detail:', error);
      setError(error.message || 'Er is een fout opgetreden bij het laden van de boeking');
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    if (!user?.organisatie_id || !bookingId) {
      return;
    }
    loadBookingDetail();
    loadInvoices();
    loadCompletionToken();
  }, [user, bookingId, loadBookingDetail, loadInvoices, loadCompletionToken]);

  const formatDate = (dateString: string | null | undefined): string => {
    if (!dateString) {
      return '-';
    }
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  };

  const formatDateTime = (dateString: string | null | undefined): string => {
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
  };

  const formatCurrency = (amount: number | null | undefined): string => {
    if (amount === null || amount === undefined) {
      return '€ 0,00';
    }
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  };

  const getPaymentStatusColor = (status: string): string => {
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
  };

  const getPaymentStatusText = (status: string): string => {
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
  };

  const getPaymentTypeText = (paymentType: string): string => {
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
  };

  const formatPaymentProvider = (provider: string | null | undefined): string => {
    if (!provider) {
      return '-';
    }

    // Normalize and format payment provider names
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
        // Capitalize first letter
        return provider.charAt(0).toUpperCase() + provider.slice(1).toLowerCase();
    }
  };

  // Calculate outstanding amount
  const getOutstandingAmount = (): number => {
    if (!bookingDetail?.booking) {
      return 0;
    }

    // If booking is cancelled, outstanding amount is always 0
    if (bookingDetail.booking.booking_status === 'cancelled') {
      return 0;
    }

    const totalAmount = bookingDetail.booking.total_amount || 0;
    const paidAmount = bookingDetail.booking.payments
      ? bookingDetail.booking.payments
          .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
          .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
      : 0;
    return totalAmount - paidAmount;
  };

  // Open payment modal
  const openPaymentModal = () => {
    const outstanding = getOutstandingAmount();
    setPaymentAmount(outstanding > 0 ? outstanding.toFixed(2) : '');
    setPaymentDescription('Restbetaling');
    setPaymentProvider('online');
    setGeneratedLink(null);
    setLinkCopied(false);
    setIsPaymentModalOpen(true);
  };

  // Close payment modal
  const closePaymentModal = () => {
    setIsPaymentModalOpen(false);
    setPaymentAmount('');
    setPaymentDescription('Restbetaling');
    setPaymentProvider('online');
    setGeneratedLink(null);
    setLinkCopied(false);
    // Reload booking data
    loadBookingDetail();
  };

  // Handle add payment
  const handleAddPayment = async () => {
    if (!bookingDetail?.booking) {
      return;
    }

    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Voer een geldig bedrag in');
      return;
    }

    setIsSubmittingPayment(true);
    setError(null);

    try {
      // Get access token
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        throw new Error('No session found');
      }

      // Get Supabase URL
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
      }
      const cleanUrl = supabaseUrl.replace(/\/$/, '');

      // Determine payment_type based on description
      let paymentType = 'remainder';
      if (
        paymentDescription.toLowerCase().includes('aanbetaling') ||
        paymentDescription.toLowerCase().includes('deposit')
      ) {
        paymentType = 'deposit';
      } else if (
        paymentDescription.toLowerCase().includes('volledig') ||
        paymentDescription.toLowerCase().includes('full')
      ) {
        paymentType = 'full';
      }

      // Call Edge Function
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-payment-create`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          booking_id: bookingDetail.booking.id,
          amount: amount,
          description: paymentDescription,
          provider: paymentProvider,
          payment_type: paymentType,
        }),
      });

      if (!response.ok) {
        let errorMessage = 'Fout bij het aanmaken van betaling';
        try {
          const errorData = await response.json();
          errorMessage = errorData.error?.message || errorMessage;
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();

      if (paymentProvider === 'cash') {
        // Cash payment - close modal and reload data
        closePaymentModal();
      } else {
        // Online payment - show link and reload data to show it in table
        if (data.payment_link) {
          setGeneratedLink(data.payment_link);
          // Reload booking data to show payment link in table
          loadBookingDetail();
        } else {
          throw new Error('Geen betaallink ontvangen');
        }
      }
    } catch (error: any) {
      console.error('Error adding payment:', error);
      setError(error.message || 'Er is een fout opgetreden bij het aanmaken van de betaling');
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  // Handle resend completion email
  const handleResendCompletionEmail = async () => {
    setIsResendingEmail(true);
    setResendMessage(null);

    try {
      const result = await resendBookingCompletionEmail(bookingId);

      if (result.success) {
        setResendMessage({ type: 'success', text: result.message });
        // Reload token data to get the new token
        loadCompletionToken();
      } else {
        setResendMessage({ type: 'error', text: result.message });
      }

      // Clear message after 5 seconds
      setTimeout(() => setResendMessage(null), 5000);
    } catch (error: any) {
      setResendMessage({ type: 'error', text: 'Er is een fout opgetreden' });
      setTimeout(() => setResendMessage(null), 5000);
    } finally {
      setIsResendingEmail(false);
    }
  };

  // Helper function to calculate outstanding balance
  const calculateOutstandingBalance = (): number => {
    if (!bookingDetail?.booking) {
      return 0;
    }

    const totalAmount = bookingDetail.booking.total_amount || 0;
    const paidAmount = bookingDetail.booking.payments
      ? bookingDetail.booking.payments
          .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
          .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
      : 0;
    return Math.max(0, totalAmount - paidAmount);
  };

  const handleSendPaymentReminder = async () => {
    if (!bookingDetail?.booking) {
      return;
    }

    setIsSendingReminder(true);
    setResendMessage(null);

    try {
      // Determine deadline string
      let deadlineString = selectedDeadline;
      if (selectedDeadline === 'Anders' && customDeadlineValue && customDeadlineUnit) {
        deadlineString = `${customDeadlineValue} ${customDeadlineUnit}`;
      }

      const result = await sendManualPaymentReminder(bookingId, deadlineString);

      if (result.success) {
        setResendMessage({ type: 'success', text: result.message });
        setIsPaymentReminderModalOpen(false);
        // Reset form
        setSelectedDeadline('48 uur');
        setCustomDeadlineValue('');
        setCustomDeadlineUnit('dagen');
        // Clear message after 5 seconds
        setTimeout(() => setResendMessage(null), 5000);
      } else {
        setResendMessage({ type: 'error', text: result.message });
        setTimeout(() => setResendMessage(null), 5000);
      }
    } catch (error: any) {
      console.error('Error sending payment reminder:', error);
      setResendMessage({
        type: 'error',
        text: 'Er is een fout opgetreden bij het versturen van de betalingsherinnering.',
      });
      setTimeout(() => setResendMessage(null), 5000);
    } finally {
      setIsSendingReminder(false);
    }
  };

  // Copy link to clipboard
  const copyPaymentLinkToClipboard = async (paymentLink: string, paymentId: string) => {
    try {
      await navigator.clipboard.writeText(paymentLink);
      setCopiedPaymentId(paymentId);
      setTimeout(() => setCopiedPaymentId(null), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
    }
  };

  const copyLinkToClipboard = async () => {
    if (!generatedLink) {
      return;
    }

    try {
      await navigator.clipboard.writeText(generatedLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy link:', err);
      setError('Kon link niet kopiëren');
    }
  };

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

  if (error || !bookingDetail) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">{error || 'Boeking niet gevonden'}</div>
        </div>
      </div>
    );
  }

  const { booking } = bookingDetail;
  const mainBooker = booking.main_booker;
  const trip = booking.trip;

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader />

      <div className="container mx-auto px-4 py-8">
        {/* Header Section */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title={`Boeking #${booking.booking_number}`} className="mb-0" />
        </div>

        {/* Hoofdboeker Card */}
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Hoofdboeker" className="mb-4" />
          <div className="grid grid-cols-2 gap-8">
            {/* Left Column */}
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
                  label="Email"
                  value={
                    <a href={`mailto:${mainBooker.email}`} className="text-gray-900 underline">
                      {mainBooker.email}
                    </a>
                  }
                />
              )}
              {mainBooker?.phone && <DataField label="Telefoon" value={mainBooker.phone} />}
            </div>

            {/* Right Column */}
            <div className="space-y-3">
              <DataField label="Boekingsnummer" value={booking.booking_number} />
              <DataField label="Boekingdatum" value={formatDateTime(booking.created_at)} />
              <DataField
                label="Totale prijs"
                value={
                  <span className="font-semibold">{formatCurrency(booking.total_amount)}</span>
                }
              />
              <DataField
                label="Betaalstatus"
                value={
                  <span
                    className={`${getPaymentStatusColor(booking.payment_status)} font-semibold`}
                  >
                    {getPaymentStatusText(booking.payment_status)}
                  </span>
                }
              />
            </div>
          </div>
        </div>

        {/* Reis Card */}
        {trip && (
          <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
            <SectionTitle title="Reis" className="mb-4" />
            <div className="space-y-3">
              <div>
                <a
                  href={`/dashboard/organisator/reizen/${trip.id}`}
                  className="text-gray-900 underline"
                >
                  {trip.reisnaam}
                </a>
              </div>
              <div className="flex items-center gap-24 text-gray-900">
                <div className="flex items-center gap-2">
                  <img src="/icons/Calendar_icon.png" alt="Calendar" className="h-10 w-10" />
                  <span>
                    {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/icons/Guide_icon.png" alt="Guide" className="h-10 w-10" />
                  <span>{trip.guide_name || 'Geen begeleider'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Producten Card */}
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Producten" className="mb-4" />
          {(() => {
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
              const grouped = new Map<
                string,
                { count: number; personTypeLabel: string; roomType: string }
              >();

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

            // Generate product data
            let productData: Array<{
              label: string;
              quantity: number;
              unitPrice: number;
              total: number;
            }> = [];

            // Try to generate from booking.pilgrims first
            const invoiceLines =
              booking.pilgrims && booking.pilgrims.length > 0
                ? generateInvoiceLinesFromPilgrims(
                    booking.pilgrims,
                    booking.room_selection,
                    trip?.reisnaam || null,
                  )
                : null;

            if (invoiceLines && invoiceLines.length > 0) {
              productData = invoiceLines;
            } else {
              // Fallback to original room_selection logic
              if (booking.room_selection && Array.isArray(booking.room_selection)) {
                productData = booking.room_selection.map((room: any) => {
                  const roomTypeLabel = room.room_type_label;
                  const quantity = room.quantity;
                  const unitPricePerPerson = room.unit_price_per_person;
                  const subtotal = quantity * unitPricePerPerson;

                  // Product name: combine trip name with room type label if trip is available
                  const productName =
                    trip && trip.reisnaam ? `${trip.reisnaam} - ${roomTypeLabel}` : roomTypeLabel;

                  return {
                    label: productName,
                    quantity,
                    unitPrice: unitPricePerPerson,
                    total: subtotal,
                  };
                });
              }
            }

            // Add extras
            if (booking.extras_selection && Array.isArray(booking.extras_selection)) {
              booking.extras_selection.forEach((extra: any) => {
                productData.push({
                  label: extra.name,
                  quantity: extra.quantity,
                  unitPrice: extra.unit_price,
                  total: extra.total_price,
                });
              });
            }

            const columns: Column<(typeof productData)[0]>[] = [
              {
                header: 'Product',
                accessor: 'label',
                className: 'text-left',
              },
              {
                header: 'Aantal',
                render: (item) => <span>{item.quantity}</span>,
              },
              {
                header: 'Prijs',
                className: 'text-center',
                render: (item) => (
                  <div className="text-center">{formatCurrency(item.unitPrice)}</div>
                ),
              },
              {
                header: 'Subtotaal',
                className: 'text-center',
                render: (item) => (
                  <div className="text-center font-medium">{formatCurrency(item.total)}</div>
                ),
              },
            ];

            return <DashboardTable columns={columns} data={productData} showActionColumn={false} />;
          })()}
        </div>

        {/* Betalingen Card */}
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <SectionTitle title="Betalingen" className="mb-0" />
            <button
              onClick={openPaymentModal}
              disabled={getOutstandingAmount() === 0}
              className={`rounded px-4 py-2 font-medium transition-colors ${
                getOutstandingAmount() === 0
                  ? 'cursor-not-allowed bg-gray-300 text-gray-500'
                  : 'bg-yellow-400 text-black hover:bg-yellow-500'
              }`}
            >
              + Betaling
            </button>
          </div>

          {/* Deel A: Het Gele Totaalblok */}
          {(() => {
            const totalAmount = booking.total_amount || 0;
            const paidAmount = booking.payments
              ? booking.payments
                  .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
                  .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
              : 0;

            // If booking is cancelled, outstanding amount is always 0
            const outstandingAmount =
              booking.booking_status === 'cancelled' ? 0 : totalAmount - paidAmount;

            return (
              <div className="mx-auto mb-8 flex w-fit items-center justify-center gap-20 rounded-lg bg-[#fcf0d3] p-8">
                {/* Kolom 1: Totaal */}
                <div className="text-center">
                  <div className="mb-1 text-base font-bold text-gray-700">Totaal te betalen</div>
                  <div className="text-base text-gray-900">{formatCurrency(totalAmount)}</div>
                </div>
                {/* Kolom 2: Betaald */}
                <div className="text-center">
                  <div className="mb-1 text-base font-bold text-gray-700">Betaald</div>
                  <div className="text-base text-gray-900">{formatCurrency(paidAmount)}</div>
                </div>
                {/* Kolom 3: Openstaand */}
                <div className="text-center">
                  <div className="mb-1 text-base font-bold text-gray-700">Openstaand</div>
                  <div
                    className={`text-base ${outstandingAmount > 0 ? 'text-red-600' : 'text-gray-900'}`}
                  >
                    {formatCurrency(outstandingAmount)}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Deel B: De Betalingstabel */}
          {booking.payments && booking.payments.length > 0 ? (
            (() => {
              const columns: Column<any>[] = [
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
                    <span
                      className="text-left break-all"
                      title={payment.stripe_payment_intent_id || undefined}
                    >
                      {payment.stripe_payment_intent_id || '-'}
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
                  render: (payment) => payment.description || '-',
                  className: 'text-left',
                },
                {
                  header: 'Betaallink',
                  className: 'text-center',
                  render: (payment) => (
                    <div className="flex justify-center">
                      {payment.payment_link && payment.payment_link.trim() !== '' ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            copyPaymentLinkToClipboard(payment.payment_link, payment.id);
                          }}
                          className="flex items-center gap-2 text-gray-600 transition-colors hover:text-gray-900"
                          title="Kopieer betaallink"
                        >
                          <Image
                            src="/icons/Copy_icon.png"
                            alt="Kopieer"
                            width={20}
                            height={20}
                            className={copiedPaymentId === payment.id ? 'opacity-50' : ''}
                          />
                          {copiedPaymentId === payment.id && (
                            <span className="text-sm text-green-600">Gekopieerd!</span>
                          )}
                        </button>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </div>
                  ),
                },
              ];

              return (
                <DashboardTable
                  columns={columns}
                  data={booking.payments}
                  showActionColumn={false}
                />
              );
            })()
          ) : (
            <div className="py-4 text-center text-base text-gray-500">Geen betalingen gevonden</div>
          )}
        </div>

        {/* Pelgrims Card */}
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Pelgrims" className="mb-4" />
          {booking.pilgrims && booking.pilgrims.length > 0 ? (
            (() => {
              const columns: Column<any>[] = [
                {
                  header: 'Voornaam',
                  render: (pilgrim) => pilgrim.first_name || '-',
                  className: 'text-left',
                },
                {
                  header: 'Achternaam',
                  render: (pilgrim) => pilgrim.last_name || '-',
                  className: 'text-left',
                },
                {
                  header: 'E-mail adres',
                  render: (pilgrim) => pilgrim.pilgrim?.email || pilgrim.email || '-',
                  className: 'text-left',
                },
              ];

              return (
                <DashboardTable
                  columns={columns}
                  data={booking.pilgrims}
                  onRowClick={(pilgrim) => {
                    if (pilgrim.pilgrim_id) {
                      router.push(`/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`);
                    }
                  }}
                />
              );
            })()
          ) : (
            <div className="py-4 text-gray-900">Geen pelgrims gevonden</div>
          )}
        </div>

        {/* Documents Card */}
        <div className="mb-6 rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Facturen & Creditnota's" className="mb-4" />
          {(() => {
            if (!bookingDetail?.booking) {
              return <div className="py-8 text-center text-gray-500">Laden...</div>;
            }

            const booking = bookingDetail.booking;
            // Check if there's an existing invoice
            const hasInvoice = invoices.some((inv) => inv.type === 'invoice');
            const creditNotes = invoices.filter((inv) => inv.type === 'credit_note');

            // Determine all items to display
            let allItems: any[];
            if (hasInvoice) {
              // If invoice exists, show all invoices (including credit notes)
              allItems = invoices;
            } else {
              // No invoice exists
              if (booking.booking_status === 'cancelled') {
                // Cancelled bookings without invoice: don't show virtual invoice
                allItems = creditNotes;
              } else {
                // Pending/Confirmed bookings without invoice: show virtual invoice
                allItems = [
                  // Virtual invoice (concept) - shown first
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
            }

            if (allItems.length === 0) {
              return (
                <div className="py-8 text-center text-gray-500">Geen documenten beschikbaar</div>
              );
            }

            return (
              <div className="space-y-3">
                {allItems.map((invoice: any) => (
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
                      onClick={() => {
                        if (invoice.isVirtual) {
                          // Navigate to invoice page without invoice_id - it will be created on load
                          router.push(`/dashboard/organisator/boekingen/${bookingId}/invoice`);
                        } else {
                          router.push(
                            `/dashboard/organisator/boekingen/${bookingId}/invoice?invoice_id=${invoice.id}`,
                          );
                        }
                      }}
                      className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500"
                    >
                      Bekijk
                    </button>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* Notities Card */}
        <BookingNotesSection
          bookingId={bookingId}
          notes={booking.notes || []}
          onNotesChange={loadBookingDetail}
        />

        {/* Footer - Action Buttons */}
        <div className="mt-6 rounded-xl bg-white p-6 shadow-sm">
          <SectionTitle title="Beheer" className="mb-4" />
          {/* Toast message for resend email */}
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
            {/* Resend Completion Email Button */}
            <div className="group relative">
              <button
                onClick={handleResendCompletionEmail}
                disabled={
                  isResendingEmail ||
                  completionToken?.used_at !== null ||
                  booking.booking_status !== 'confirmed'
                }
                className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isResendingEmail ? 'Versturen...' : 'Stuur boekingsbevestiging opnieuw'}
              </button>
              {/* Tooltip when disabled because already completed */}
              {completionToken?.used_at && (
                <div className="pointer-events-none absolute bottom-full left-1/2 mb-2 -translate-x-1/2 transform rounded-lg bg-gray-900 px-3 py-2 text-sm whitespace-nowrap text-white opacity-0 transition-opacity group-hover:opacity-100">
                  Pelgrim heeft gegevens al definitief ingevuld
                  <div className="absolute top-full left-1/2 -mt-1 -translate-x-1/2 transform border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
            </div>

            {/* Send Payment Reminder Button */}
            <button
              onClick={() => setIsPaymentReminderModalOpen(true)}
              disabled={
                booking.booking_status !== 'confirmed' || calculateOutstandingBalance() <= 0
              }
              className="rounded-lg bg-yellow-400 px-4 py-2 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Stuur betalingsherinnering
            </button>

            {/* Cancel Booking Button */}
            <button
              onClick={() => setIsCancelModalOpen(true)}
              disabled={booking.booking_status === 'cancelled'}
              className="rounded-lg bg-red-600 px-4 py-2 font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Boeking annuleren
            </button>
          </div>
        </div>
      </div>

      {/* Cancel Booking Modal */}
      {bookingDetail && (
        <CancelBookingModal
          isOpen={isCancelModalOpen}
          onClose={() => setIsCancelModalOpen(false)}
          bookingId={bookingId}
          bookingNumber={bookingDetail.booking.booking_number}
          onSuccess={() => {
            loadBookingDetail();
            loadInvoices();
          }}
        />
      )}

      {/* Payment Reminder Modal */}
      <StandardModal
        isOpen={isPaymentReminderModalOpen}
        title="Betalingsherinnering versturen"
        onClose={() => {
          setIsPaymentReminderModalOpen(false);
          setSelectedDeadline('48 uur');
          setCustomDeadlineValue('');
          setCustomDeadlineUnit('dagen');
        }}
        maxWidth="md"
      >
        <div className="space-y-6">
          <p className="text-gray-700">Binnen welk termijn moet de betaling worden gedaan?</p>

          {/* Radio Options */}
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
                  onChange={(e) => setSelectedDeadline(e.target.value)}
                  className="mr-3 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
                />
                <span className="font-medium text-gray-800">{option}</span>
              </label>
            ))}
          </div>

          {/* Custom Deadline Input */}
          {selectedDeadline === 'Anders' && (
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="mb-2 block text-sm font-medium text-gray-700">Aantal</label>
                <input
                  type="number"
                  min="1"
                  value={customDeadlineValue}
                  onChange={(e) => setCustomDeadlineValue(e.target.value)}
                  placeholder="Bijv. 5"
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
                />
              </div>
              <div className="flex-1">
                <label className="mb-2 block text-sm font-medium text-gray-700">Eenheid</label>
                <select
                  value={customDeadlineUnit}
                  onChange={(e) => setCustomDeadlineUnit(e.target.value as 'dagen' | 'uur')}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
                >
                  <option value="dagen">Dagen</option>
                  <option value="uur">Uur</option>
                </select>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex justify-end gap-3 border-t pt-4">
            <button
              onClick={() => {
                setIsPaymentReminderModalOpen(false);
                setSelectedDeadline('48 uur');
                setCustomDeadlineValue('');
                setCustomDeadlineUnit('dagen');
              }}
              className="rounded-lg bg-gray-100 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-200"
            >
              Annuleren
            </button>
            <button
              onClick={handleSendPaymentReminder}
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

      {/* Payment Modal */}
      <StandardModal
        isOpen={isPaymentModalOpen}
        title={generatedLink ? 'Betaallink aangemaakt' : 'Betaling toevoegen'}
        onClose={closePaymentModal}
        showCloseButton={!!generatedLink}
        closeButtonText="Sluiten"
        maxWidth="md"
      >
        {generatedLink ? (
          /* Link Generated View */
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
                  value={generatedLink}
                  className="flex-1 rounded-lg border border-gray-300 bg-gray-50 px-4 py-2 text-sm"
                />
                <button
                  onClick={copyLinkToClipboard}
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
        ) : (
          /* Payment Form */
          <div>
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            <div className="mb-6 space-y-4">
              {/* Bedrag */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Bedrag</label>
                <div className="relative">
                  <span className="absolute top-1/2 left-3 -translate-y-1/2 transform text-gray-500">
                    €
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 py-2 pr-4 pl-8 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Omschrijving */}
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">Omschrijving</label>
                <input
                  type="text"
                  value={paymentDescription}
                  onChange={(e) => setPaymentDescription(e.target.value)}
                  className="w-full rounded-lg border border-gray-300 px-4 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
                  placeholder="Restbetaling"
                />
              </div>

              {/* Betaalwijze */}
              <div>
                <label className="mb-3 block text-sm font-medium text-gray-700">Betaalwijze</label>
                <div className="grid grid-cols-2 gap-4">
                  {/* Online Option */}
                  <button
                    type="button"
                    onClick={() => setPaymentProvider('online')}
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

                  {/* Cash Option */}
                  <button
                    type="button"
                    onClick={() => setPaymentProvider('cash')}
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

            {/* Footer Buttons */}
            <div className="flex gap-3">
              <button
                onClick={closePaymentModal}
                className="flex-1 rounded-lg border-2 border-gray-300 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-50"
              >
                Annuleren
              </button>
              <button
                onClick={handleAddPayment}
                disabled={isSubmittingPayment || !paymentAmount}
                className="flex-1 rounded-lg bg-yellow-400 py-3 font-medium text-black transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSubmittingPayment ? 'Bezig...' : 'Aanmaken'}
              </button>
            </div>
          </div>
        )}
      </StandardModal>
    </div>
  );
}
