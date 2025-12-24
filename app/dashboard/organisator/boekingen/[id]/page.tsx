'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import StandardModal from '@/components/ui/StandardModal'
import BookingNotesSection from '@/components/ui/BookingNotesSection'
import CancelBookingModal from '@/components/ui/CancelBookingModal'
import { Calendar, User, Mail, Phone, ChevronRight, MoreVertical, Link2, Wallet, Copy, Check, FileText, RefreshCw } from 'lucide-react'
import { resendBookingCompletionEmail, sendManualPaymentReminder } from '@/lib/actions/booking'
import Image from 'next/image'

interface BookingDetail {
  booking: {
    id: string
    booking_number: string
    created_at: string
    total_amount: number
    deposit_amount: number | null
    payment_status: string
    booking_status: string
    room_selection: any[]
    extras_selection: any[]
    main_booker: {
      first_name: string | null
      last_name: string | null
      email: string | null
      phone: string | null
    } | null
    trip: {
      id: string
      reisnaam: string
      startdatum: string
      einddatum: string
      guide_name: string | null
    } | null
    pilgrims: Array<{
      id: string
      pilgrim_id: string | null
      first_name: string | null
      last_name: string | null
      email: string | null
      phone: string | null
      type: string
      person_type_label: string | null
      preferred_roomtype: string | null
      pilgrim: {
        id: string
        email: string | null
        voornaam: string | null
        achternaam: string | null
      } | null
    }>
    notes: Array<{
      id: string
      note_text: string
      attachments: string[]
      created_at: string
      updated_at: string
      author_name: string
      author_id: string | null
    }>
    payments: Array<{
      id: string
      amount: number
      currency: string
      payment_type: string
      payment_provider: string | null
      stripe_status: string | null
      stripe_payment_intent_id: string | null
      description: string | null
      payment_link: string | null
      created_at: string
    }>
  }
}

interface CompletionToken {
  id: string
  token: string
  used_at: string | null
  expires_at: string
  created_at: string
}

export default function BookingDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [bookingDetail, setBookingDetail] = useState<BookingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Payment modal state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [paymentAmount, setPaymentAmount] = useState<string>('')
  const [paymentDescription, setPaymentDescription] = useState('Restbetaling')
  const [paymentProvider, setPaymentProvider] = useState<'cash' | 'online'>('online')
  const [generatedLink, setGeneratedLink] = useState<string | null>(null)
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false)
  const [linkCopied, setLinkCopied] = useState(false)
  const [copiedPaymentId, setCopiedPaymentId] = useState<string | null>(null)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [invoices, setInvoices] = useState<Array<{ id: string; invoice_number: string; type: string; created_at: string }>>([])
  const [completionToken, setCompletionToken] = useState<CompletionToken | null>(null)
  const [isResendingEmail, setIsResendingEmail] = useState(false)
  const [resendMessage, setResendMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  // Payment reminder modal state
  const [isPaymentReminderModalOpen, setIsPaymentReminderModalOpen] = useState(false)
  const [selectedDeadline, setSelectedDeadline] = useState<string>('48 uur')
  const [customDeadlineValue, setCustomDeadlineValue] = useState<string>('')
  const [customDeadlineUnit, setCustomDeadlineUnit] = useState<'dagen' | 'uur'>('dagen')
  const [isSendingReminder, setIsSendingReminder] = useState(false)

  const bookingId = params.id as string

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }
        const { userService } = await import('@/lib/database')
        const userData = await userService.getById(authUser.id)
        setUser(userData)
      } catch (error) {
        console.error('Error fetching user:', error)
        router.push('/login')
      }
    }
    getUser()
  }, [router])

  const loadInvoices = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        return
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/invoices`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      })

      if (response.ok) {
        const data = await response.json()
        setInvoices(data.invoices || [])
      }
    } catch (error) {
      console.error('Error loading invoices:', error)
    }
  }, [bookingId])

  const loadCompletionToken = useCallback(async () => {
    try {
      // Fetch the most recent completion token for this booking
      const { data: token, error } = await supabase
        .from('booking_completion_tokens')
        .select('id, token, used_at, expires_at, created_at')
        .eq('booking_id', bookingId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single()

      if (!error && token) {
        setCompletionToken(token)
      }
    } catch (error) {
      console.error('Error loading completion token:', error)
    }
  }, [bookingId])

  const loadBookingDetail = useCallback(async () => {
    try {
      setLoading(true)
      setError(null)

      // Get access token
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      // Get Supabase URL from environment variable
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured')
      }
      const cleanUrl = supabaseUrl.replace(/\/$/, '')

      // Call Edge Function
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-booking-detail/${bookingId}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        let errorMessage = 'Failed to load booking details'
        try {
          const errorData = await response.json()
          errorMessage = errorData.error?.message || errorMessage
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`
        }
        throw new Error(errorMessage)
      }

      const data = await response.json()
      // Debug: Check if payment_link is present
      if (data?.booking?.payments) {
        console.log('[BookingDetail] Payments data:', data.booking.payments.map((p: any) => ({
          id: p.id,
          payment_link: p.payment_link,
          has_link: !!p.payment_link
        })))
      }
      setBookingDetail(data)
    } catch (error: any) {
      console.error('Error loading booking detail:', error)
      setError(error.message || 'Er is een fout opgetreden bij het laden van de boeking')
    } finally {
      setLoading(false)
    }
  }, [bookingId])

  useEffect(() => {
    if (!user?.organisatie_id || !bookingId) return
    loadBookingDetail()
    loadInvoices()
    loadCompletionToken()
  }, [user, bookingId, loadBookingDetail, loadInvoices, loadCompletionToken])

  const formatDate = (dateString: string | null | undefined): string => {
    if (!dateString) return '-'
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const formatDateTime = (dateString: string | null | undefined): string => {
    if (!dateString) return '-'
    return new Date(dateString).toLocaleString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatCurrency = (amount: number | null | undefined): string => {
    if (amount === null || amount === undefined) return '€ 0,00'
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  }

  const getPaymentStatusColor = (status: string): string => {
    switch (status) {
      case 'paid':
        return 'text-green-600'
      case 'deposit_paid':
        return 'text-orange-600'
      case 'unpaid':
      case 'awaiting_payment':
        return 'text-red-600'
      default:
        return 'text-gray-600'
    }
  }

  const getPaymentStatusText = (status: string): string => {
    switch (status) {
      case 'paid':
        return 'Betaald'
      case 'deposit_paid':
        return 'Aanbetaald'
      case 'unpaid':
      case 'awaiting_payment':
        return 'Niet betaald'
      default:
        return status
    }
  }

  const getPaymentTypeText = (paymentType: string): string => {
    switch (paymentType) {
      case 'deposit':
        return 'Aanbetaling'
      case 'remainder':
        return 'Restbetaling'
      case 'full':
        return 'Volledig'
      default:
        return paymentType
    }
  }

  const formatPaymentProvider = (provider: string | null | undefined): string => {
    if (!provider) return '-'
    
    // Normalize and format payment provider names
    const normalized = provider.toLowerCase().trim()
    switch (normalized) {
      case 'ideal':
        return 'iDEAL'
      case 'bancontact':
        return 'Bancontact'
      case 'creditcard':
      case 'credit_card':
      case 'card':
        return 'Creditcard'
      case 'cash':
      case 'contant':
        return 'Contant'
      default:
        // Capitalize first letter
        return provider.charAt(0).toUpperCase() + provider.slice(1).toLowerCase()
    }
  }

  // Calculate outstanding amount
  const getOutstandingAmount = (): number => {
    if (!bookingDetail?.booking) return 0
    
    // If booking is cancelled, outstanding amount is always 0
    if (bookingDetail.booking.booking_status === 'cancelled') {
      return 0
    }
    
    const totalAmount = bookingDetail.booking.total_amount || 0
    const paidAmount = bookingDetail.booking.payments
      ? bookingDetail.booking.payments
          .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
          .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
      : 0
    return totalAmount - paidAmount
  }

  // Open payment modal
  const openPaymentModal = () => {
    const outstanding = getOutstandingAmount()
    setPaymentAmount(outstanding > 0 ? outstanding.toFixed(2) : '')
    setPaymentDescription('Restbetaling')
    setPaymentProvider('online')
    setGeneratedLink(null)
    setLinkCopied(false)
    setIsPaymentModalOpen(true)
  }

  // Close payment modal
  const closePaymentModal = () => {
    setIsPaymentModalOpen(false)
    setPaymentAmount('')
    setPaymentDescription('Restbetaling')
    setPaymentProvider('online')
    setGeneratedLink(null)
    setLinkCopied(false)
    // Reload booking data
    loadBookingDetail()
  }

  // Handle add payment
  const handleAddPayment = async () => {
    if (!bookingDetail?.booking) return

    const amount = parseFloat(paymentAmount)
    if (isNaN(amount) || amount <= 0) {
      setError('Voer een geldig bedrag in')
      return
    }

    setIsSubmittingPayment(true)
    setError(null)

    try {
      // Get access token
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      // Get Supabase URL
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured')
      }
      const cleanUrl = supabaseUrl.replace(/\/$/, '')

      // Determine payment_type based on description
      let paymentType = 'remainder'
      if (paymentDescription.toLowerCase().includes('aanbetaling') || paymentDescription.toLowerCase().includes('deposit')) {
        paymentType = 'deposit'
      } else if (paymentDescription.toLowerCase().includes('volledig') || paymentDescription.toLowerCase().includes('full')) {
        paymentType = 'full'
      }

      // Call Edge Function
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-payment-create`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          booking_id: bookingDetail.booking.id,
          amount: amount,
          description: paymentDescription,
          provider: paymentProvider,
          payment_type: paymentType,
        }),
      })

      if (!response.ok) {
        let errorMessage = 'Fout bij het aanmaken van betaling'
        try {
          const errorData = await response.json()
          errorMessage = errorData.error?.message || errorMessage
        } catch (e) {
          errorMessage = `HTTP ${response.status}: ${response.statusText}`
        }
        throw new Error(errorMessage)
      }

      const data = await response.json()

      if (paymentProvider === 'cash') {
        // Cash payment - close modal and reload data
        closePaymentModal()
      } else {
        // Online payment - show link and reload data to show it in table
        if (data.payment_link) {
          setGeneratedLink(data.payment_link)
          // Reload booking data to show payment link in table
          loadBookingDetail()
        } else {
          throw new Error('Geen betaallink ontvangen')
        }
      }
    } catch (error: any) {
      console.error('Error adding payment:', error)
      setError(error.message || 'Er is een fout opgetreden bij het aanmaken van de betaling')
    } finally {
      setIsSubmittingPayment(false)
    }
  }

  // Handle resend completion email
  const handleResendCompletionEmail = async () => {
    setIsResendingEmail(true)
    setResendMessage(null)

    try {
      const result = await resendBookingCompletionEmail(bookingId)
      
      if (result.success) {
        setResendMessage({ type: 'success', text: result.message })
        // Reload token data to get the new token
        loadCompletionToken()
      } else {
        setResendMessage({ type: 'error', text: result.message })
      }

      // Clear message after 5 seconds
      setTimeout(() => setResendMessage(null), 5000)
    } catch (error: any) {
      setResendMessage({ type: 'error', text: 'Er is een fout opgetreden' })
      setTimeout(() => setResendMessage(null), 5000)
    } finally {
      setIsResendingEmail(false)
    }
  }

  // Helper function to calculate outstanding balance
  const calculateOutstandingBalance = (): number => {
    if (!bookingDetail?.booking) return 0
    
    const totalAmount = bookingDetail.booking.total_amount || 0
    const paidAmount = bookingDetail.booking.payments
      ? bookingDetail.booking.payments
          .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
          .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
      : 0
    return Math.max(0, totalAmount - paidAmount)
  }

  const handleSendPaymentReminder = async () => {
    if (!bookingDetail?.booking) return

    setIsSendingReminder(true)
    setResendMessage(null)

    try {
      // Determine deadline string
      let deadlineString = selectedDeadline
      if (selectedDeadline === 'Anders' && customDeadlineValue && customDeadlineUnit) {
        deadlineString = `${customDeadlineValue} ${customDeadlineUnit}`
      }

      const result = await sendManualPaymentReminder(bookingId, deadlineString)

      if (result.success) {
        setResendMessage({ type: 'success', text: result.message })
        setIsPaymentReminderModalOpen(false)
        // Reset form
        setSelectedDeadline('48 uur')
        setCustomDeadlineValue('')
        setCustomDeadlineUnit('dagen')
        // Clear message after 5 seconds
        setTimeout(() => setResendMessage(null), 5000)
      } else {
        setResendMessage({ type: 'error', text: result.message })
        setTimeout(() => setResendMessage(null), 5000)
      }
    } catch (error: any) {
      console.error('Error sending payment reminder:', error)
      setResendMessage({ type: 'error', text: 'Er is een fout opgetreden bij het versturen van de betalingsherinnering.' })
      setTimeout(() => setResendMessage(null), 5000)
    } finally {
      setIsSendingReminder(false)
    }
  }

  // Copy link to clipboard
  const copyPaymentLinkToClipboard = async (paymentLink: string, paymentId: string) => {
    try {
      await navigator.clipboard.writeText(paymentLink)
      setCopiedPaymentId(paymentId)
      setTimeout(() => setCopiedPaymentId(null), 2000)
    } catch (err) {
      console.error('Failed to copy link:', err)
    }
  }

  const copyLinkToClipboard = async () => {
    if (!generatedLink) return
    
    try {
      await navigator.clipboard.writeText(generatedLink)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2000)
    } catch (err) {
      console.error('Failed to copy link:', err)
      setError('Kon link niet kopiëren')
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center">Laden...</div>
        </div>
      </div>
    )
  }

  if (error || !bookingDetail) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">{error || 'Boeking niet gevonden'}</div>
        </div>
      </div>
    )
  }

  const { booking } = bookingDetail
  const mainBooker = booking.main_booker
  const trip = booking.trip

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader />

      <div className="container mx-auto px-4 py-8">
        {/* Header Section */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">
            Boeking #{booking.booking_number}
          </h1>
        </div>

        {/* Hoofdboeker Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Hoofdboeker</h2>
          <div className="grid grid-cols-2 gap-8">
            {/* Left Column */}
            <div className="space-y-3">
              <div>
                <span className="text-base font-medium text-gray-700">Volledige naam: </span>
                <span className="text-gray-900">
                  {mainBooker?.first_name && mainBooker?.last_name
                    ? `${mainBooker.first_name} ${mainBooker.last_name}`
                    : 'Niet ingevuld'}
                </span>
              </div>
              {mainBooker?.email && (
                <div>
                  <span className="text-base font-medium text-gray-700">Email: </span>
                  <a href={`mailto:${mainBooker.email}`} className="text-gray-900 underline">
                    {mainBooker.email}
                  </a>
                </div>
              )}
              {mainBooker?.phone && (
                <div>
                  <span className="text-base font-medium text-gray-700">Telefoon: </span>
                  <span className="text-gray-900">{mainBooker.phone}</span>
                </div>
              )}
            </div>

            {/* Right Column */}
            <div className="space-y-3">
              <div>
                <span className="text-base font-medium text-gray-700">Boekingsnummer: </span>
                <span className="text-gray-900">{booking.booking_number}</span>
              </div>
              <div>
                <span className="text-base font-medium text-gray-700">Boekingdatum: </span>
                <span className="text-gray-900">{formatDate(booking.created_at)}</span>
              </div>
              <div>
                <span className="text-base font-medium text-gray-700">Totale prijs: </span>
                <span className="text-gray-900 font-semibold">{formatCurrency(booking.total_amount)}</span>
              </div>
              <div>
                <span className="text-base font-medium text-gray-700">Betaalstatus: </span>
                <span className={`${getPaymentStatusColor(booking.payment_status)} font-semibold`}>
                  {getPaymentStatusText(booking.payment_status)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Reis Card */}
        {trip && (
          <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
            <h2 className="text-xl font-semibold mb-4 text-gray-800">Reis</h2>
            <div className="space-y-3">
              <div>
                <a href={`/dashboard/organisator/reizen/${trip.id}`} className="text-gray-900 underline">
                  {trip.reisnaam}
                </a>
              </div>
              <div className="flex items-center gap-24 text-gray-900">
                <div className="flex items-center gap-2">
                  <img src="/Calendar_icon.png" alt="Calendar" className="w-10 h-10" />
                  <span>
                    {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <img src="/Guide_icon.png" alt="Guide" className="w-10 h-10" />
                  <span>{trip.guide_name || 'Geen begeleider'}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Producten Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Producten</h2>
          <div className="overflow-x-auto">
            <table className="w-full table-fixed">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[40%]">Product</th>
                  <th className="text-center py-3 px-4 text-base font-medium text-gray-500 w-[15%]">Aantal</th>
                  <th className="text-right py-3 px-4 text-base font-medium text-gray-500 w-[22.5%]">Prijs</th>
                  <th className="text-right py-3 px-4 text-base font-medium text-gray-500 w-[22.5%]">Subtotaal</th>
                </tr>
              </thead>
              <tbody>
                {/* Room Selections - Generated from booking_pilgrims if available, otherwise fallback to room_selection */}
                {(() => {
                  // Helper functie om factuurregels te genereren op basis van booking_pilgrims
                  const generateInvoiceLinesFromPilgrims = (
                    bookingPilgrims: Array<{ person_type_label: string | null; preferred_roomtype: string | null }> | undefined,
                    roomSelection: any[] | undefined,
                    tripName: string | null
                  ) => {
                    if (!bookingPilgrims || bookingPilgrims.length === 0) {
                      return []
                    }

                    // Groepeer pelgrims op person_type_label + preferred_roomtype
                    const grouped = new Map<string, { count: number; personTypeLabel: string; roomType: string }>()
                    
                    // Tel baby's apart (zij hebben geen preferred_roomtype)
                    let babyCount = 0
                    
                    bookingPilgrims.forEach((pilgrim) => {
                      const personTypeLabel = pilgrim.person_type_label || 'Volwassenen'
                      const roomType = pilgrim.preferred_roomtype || ''
                      
                      // Check of dit een baby is (geen roomtype en person_type_label bevat "Baby")
                      const isBaby = !roomType && (
                        personTypeLabel.toLowerCase().includes('baby') || 
                        personTypeLabel.toLowerCase().includes("baby's")
                      )
                      
                      if (isBaby) {
                        babyCount++
                        return // Skip verder verwerken, baby's worden apart toegevoegd
                      }
                      
                      if (!roomType) return // Skip andere pelgrims zonder roomtype
                      
                      const key = `${personTypeLabel}|${roomType}`
                      const existing = grouped.get(key)
                      
                      if (existing) {
                        existing.count++
                      } else {
                        grouped.set(key, {
                          count: 1,
                          personTypeLabel,
                          roomType
                        })
                      }
                    })

                    // Converteer naar array en genereer factuurregels
                    const invoiceLines: Array<{
                      label: string
                      quantity: number
                      unitPrice: number
                      total: number
                    }> = []

                    grouped.forEach((group) => {
                      // Zoek de prijs uit room_selection op basis van room_type_label
                      const roomSelectionItem = roomSelection?.find(
                        (room: any) => room.room_type_label === group.roomType
                      )
                      
                      const unitPrice = roomSelectionItem?.unit_price_per_person || 0
                      
                      // Converteer person_type_label van meervoud naar enkelvoud voor weergave
                      let displayPersonType = group.personTypeLabel
                      if (displayPersonType === 'Volwassenen') {
                        displayPersonType = 'Volwassene'
                      } else if (displayPersonType === 'Kinderen') {
                        displayPersonType = 'Kind'
                      } else if (displayPersonType.endsWith('en')) {
                        displayPersonType = displayPersonType.slice(0, -2)
                      }

                      const label = tripName
                        ? `${displayPersonType} - ${group.roomType}`
                        : `${displayPersonType} - ${group.roomType}`

                      invoiceLines.push({
                        label,
                        quantity: group.count,
                        unitPrice,
                        total: group.count * unitPrice
                      })
                    })

                    // Voeg baby's toe als aparte regel (prijs is €0 omdat baby's geen kamer nodig hebben)
                    if (babyCount > 0) {
                      invoiceLines.push({
                        label: 'Baby (op kamer bij ouders)',
                        quantity: babyCount,
                        unitPrice: 0, // Baby's hebben geen prijs (of kunnen later worden aangepast)
                        total: 0
                      })
                    }

                    return invoiceLines
                  }

                  // Try to generate from booking.pilgrims first
                  const invoiceLines = booking.pilgrims && booking.pilgrims.length > 0
                    ? generateInvoiceLinesFromPilgrims(
                        booking.pilgrims,
                        booking.room_selection,
                        trip?.reisnaam || null
                      )
                    : null

                  if (invoiceLines && invoiceLines.length > 0) {
                    // Use generated lines from booking_pilgrims
                    return invoiceLines.map((line, index) => (
                      <tr key={`room-${index}`} className="border-b border-gray-100">
                        <td className="py-4 px-4 text-gray-900 w-[40%]">{line.label}</td>
                        <td className="py-4 px-4 text-gray-900 text-center w-[15%]">{line.quantity}</td>
                        <td className="py-4 px-4 text-gray-900 text-right w-[22.5%]">{formatCurrency(line.unitPrice)}</td>
                        <td className="py-4 px-4 text-gray-900 text-right font-medium w-[22.5%]">{formatCurrency(line.total)}</td>
                      </tr>
                    ))
                  } else {
                    // Fallback to original room_selection logic
                    return booking.room_selection && Array.isArray(booking.room_selection) && booking.room_selection.map((room: any, index: number) => {
                  // Use snapshot data directly (no fallbacks)
                  const roomTypeLabel = room.room_type_label
                  const quantity = room.quantity
                  const unitPricePerPerson = room.unit_price_per_person
                  const subtotal = quantity * unitPricePerPerson
                  
                  // Product name: combine trip name with room type label if trip is available
                  const productName = trip && trip.reisnaam 
                    ? `${trip.reisnaam} - ${roomTypeLabel}`
                    : roomTypeLabel

                  return (
                    <tr key={`room-${index}`} className="border-b border-gray-100">
                      <td className="py-4 px-4 text-gray-900 w-[40%]">{productName}</td>
                      <td className="py-4 px-4 text-gray-900 text-center w-[15%]">{quantity}</td>
                      <td className="py-4 px-4 text-gray-900 text-right w-[22.5%]">{formatCurrency(unitPricePerPerson)}</td>
                      <td className="py-4 px-4 text-gray-900 text-right font-medium w-[22.5%]">{formatCurrency(subtotal)}</td>
                    </tr>
                  )
                    })
                  }
                })()}

                {/* Extras Selections - Direct from snapshot */}
                {booking.extras_selection && Array.isArray(booking.extras_selection) && booking.extras_selection.map((extra: any, index: number) => {
                  // Use snapshot data directly (no fallbacks)
                  const extraName = extra.name
                  const quantity = extra.quantity
                  const unitPrice = extra.unit_price
                  const totalPrice = extra.total_price // Use stored total_price from snapshot

                  return (
                    <tr key={`extra-${index}`} className="border-b border-gray-100">
                      <td className="py-4 px-4 text-gray-900 w-[40%]">{extraName}</td>
                      <td className="py-4 px-4 text-gray-900 text-center w-[15%]">{quantity}</td>
                      <td className="py-4 px-4 text-gray-900 text-right w-[22.5%]">{formatCurrency(unitPrice)}</td>
                      <td className="py-4 px-4 text-gray-900 text-right font-medium w-[22.5%]">{formatCurrency(totalPrice)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Betalingen Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-xl font-semibold text-gray-800">Betalingen</h2>
            <button
              onClick={openPaymentModal}
              disabled={getOutstandingAmount() === 0}
              className={`px-4 py-2 rounded font-medium transition-colors ${
                getOutstandingAmount() === 0
                  ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                  : 'bg-yellow-400 text-black hover:bg-yellow-500'
              }`}
            >
              + Betaling
            </button>
          </div>
          
          {/* Deel A: Het Gele Totaalblok */}
          {(() => {
            const totalAmount = booking.total_amount || 0
            const paidAmount = booking.payments
              ? booking.payments
                  .filter((p: any) => p.stripe_status === 'paid' || p.stripe_status === 'succeeded')
                  .reduce((sum: number, p: any) => sum + (parseFloat(p.amount.toString()) || 0), 0)
              : 0
            
            // If booking is cancelled, outstanding amount is always 0
            const outstandingAmount = booking.booking_status === 'cancelled' 
              ? 0 
              : totalAmount - paidAmount

            return (
              <div className="bg-[#fcf0d3] rounded-lg p-8 mb-8 flex justify-center gap-20 items-center w-fit mx-auto">
                {/* Kolom 1: Totaal */}
                <div className="text-center">
                  <div className="text-base font-bold text-gray-700 mb-1">Totaal te betalen</div>
                  <div className="text-base text-gray-900">{formatCurrency(totalAmount)}</div>
                </div>
                {/* Kolom 2: Betaald */}
                <div className="text-center">
                  <div className="text-base font-bold text-gray-700 mb-1">Betaald</div>
                  <div className="text-base text-gray-900">{formatCurrency(paidAmount)}</div>
                </div>
                {/* Kolom 3: Openstaand */}
                <div className="text-center">
                  <div className="text-base font-bold text-gray-700 mb-1">Openstaand</div>
                  <div className={`text-base ${outstandingAmount > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                    {formatCurrency(outstandingAmount)}
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Deel B: De Betalingstabel */}
          <div className="overflow-x-auto">
            <table className="w-full table-fixed">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[12%]">Datum & tijd</th>
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[24%]">Transactie ID</th>
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[10%]">Soort betaling</th>
                  <th className="text-right py-3 px-4 pr-12 text-base font-medium text-gray-500 w-[12%]">Bedrag</th>
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[12%]">Betaalmethode</th>
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[18%]">Omschrijving</th>
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500 w-[8%]">Betaallink</th>
                </tr>
              </thead>
              <tbody>
                {booking.payments && booking.payments.length > 0 ? (
                  booking.payments.map((payment: any) => (
                    <tr key={payment.id} className="border-b border-gray-100">
                      <td className="py-4 px-4 text-base text-gray-900 w-[12%] truncate">
                        {formatDateTime(payment.created_at)}
                      </td>
                      <td className="py-4 px-4 text-base text-gray-900 w-[24%] break-all" title={payment.stripe_payment_intent_id || undefined}>
                        {payment.stripe_payment_intent_id || '-'}
                      </td>
                      <td className="py-4 px-4 text-base text-gray-900 w-[10%]">
                        {getPaymentTypeText(payment.payment_type)}
                      </td>
                      <td className="py-4 px-4 pr-12 text-base text-gray-900 text-right w-[12%] font-medium">
                        {formatCurrency(payment.amount)}
                      </td>
                      <td className="py-4 px-4 text-base text-gray-900 w-[12%]">
                        {formatPaymentProvider(payment.payment_provider)}
                      </td>
                      <td className="py-4 px-4 text-base text-gray-900 w-[18%]">
                        {payment.description || '-'}
                      </td>
                      <td className="py-4 px-4 w-[8%]">
                        {payment.payment_link && payment.payment_link.trim() !== '' ? (
                          <button
                            onClick={() => copyPaymentLinkToClipboard(payment.payment_link, payment.id)}
                            className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors"
                            title="Kopieer betaallink"
                          >
                            <Image
                              src="/Copy_icon.png"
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
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="py-4 px-4 text-base text-gray-500 text-center">
                      Geen betalingen gevonden
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pelgrims Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Pelgrims</h2>
          <div className="space-y-0">
            {booking.pilgrims && booking.pilgrims.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500"></th>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500">Voornaam</th>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500">Achternaam</th>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500">E-mail adres</th>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {booking.pilgrims.map((pilgrim) => (
                      <tr
                        key={pilgrim.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
                        onClick={() => {
                          if (pilgrim.pilgrim_id) {
                            router.push(`/dashboard/organisator/pelgrims/${pilgrim.pilgrim_id}`)
                          }
                        }}
                      >
                        <td className="py-3 px-4">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                            <User className="w-5 h-5 text-gray-600" />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.first_name || '-'}</td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.last_name || '-'}</td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.pilgrim?.email || pilgrim.email || '-'}</td>
                        <td className="py-3 px-4">
                          <ChevronRight className="w-5 h-5 text-yellow-500" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-gray-900 py-4">Geen pelgrims gevonden</div>
            )}
          </div>
        </div>

        {/* Documents Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Facturen & Creditnota's</h2>
          {(() => {
            if (!bookingDetail?.booking) {
              return (
                <div className="text-center py-8 text-gray-500">
                  Laden...
                </div>
              )
            }
            
            const booking = bookingDetail.booking
            // Check if there's an existing invoice
            const hasInvoice = invoices.some(inv => inv.type === 'invoice')
            const creditNotes = invoices.filter(inv => inv.type === 'credit_note')
            
            // Determine all items to display
            let allItems: any[]
            if (hasInvoice) {
              // If invoice exists, show all invoices (including credit notes)
              allItems = invoices
            } else {
              // No invoice exists
              if (booking.booking_status === 'cancelled') {
                // Cancelled bookings without invoice: don't show virtual invoice
                allItems = creditNotes
              } else {
                // Pending/Confirmed bookings without invoice: show virtual invoice
                allItems = [
                  // Virtual invoice (concept) - shown first
                  {
                    id: 'virtual-invoice',
                    invoice_number: booking.booking_number,
                    type: 'invoice',
                    created_at: booking.created_at,
                    isVirtual: true
                  },
                  ...creditNotes
                ]
              }
            }
            
            if (allItems.length === 0) {
              return (
                <div className="text-center py-8 text-gray-500">
                  Geen documenten beschikbaar
                </div>
              )
            }
            
            return (
              <div className="space-y-3">
                {allItems.map((invoice: any) => (
                  <div
                    key={invoice.id}
                    className="flex items-center justify-between p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <FileText
                        className={`w-5 h-5 ${
                          invoice.type === 'credit_note' ? 'text-orange-600' : 'text-gray-600'
                        }`}
                      />
                      <div>
                        <div className={`font-medium ${
                          invoice.type === 'credit_note' ? 'text-orange-600' : 'text-gray-900'
                        }`}>
                          {invoice.isVirtual ? `Factuur #${invoice.invoice_number}` : invoice.invoice_number}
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
                          router.push(`/dashboard/organisator/boekingen/${bookingId}/invoice`)
                        } else {
                          router.push(`/dashboard/organisator/boekingen/${bookingId}/invoice?invoice_id=${invoice.id}`)
                        }
                      }}
                      className="px-4 py-2 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors"
                    >
                      Bekijk
                    </button>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>

        {/* Notities Card */}
        <BookingNotesSection
          bookingId={bookingId}
          notes={booking.notes || []}
          onNotesChange={loadBookingDetail}
        />

        {/* Footer - Action Buttons */}
        <div className="bg-white rounded-xl shadow-sm p-6 mt-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Beheer</h2>
          {/* Toast message for resend email */}
          {resendMessage && (
            <div className={`mb-4 p-4 rounded-lg ${
              resendMessage.type === 'success' 
                ? 'bg-green-50 text-green-800 border border-green-200' 
                : 'bg-red-50 text-red-800 border border-red-200'
            }`}>
              {resendMessage.text}
            </div>
          )}
          
          <div className="flex gap-3">
            {/* Resend Completion Email Button */}
            <div className="relative group">
              <button
                onClick={handleResendCompletionEmail}
                disabled={isResendingEmail || completionToken?.used_at !== null || booking.booking_status === 'cancelled'}
                className="py-2 px-4 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isResendingEmail ? 'Versturen...' : 'Stuur boekingsbevestiging opnieuw'}
              </button>
              {/* Tooltip when disabled because already completed */}
              {completionToken?.used_at && (
                <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 px-3 py-2 bg-gray-900 text-white text-sm rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                  Pelgrim heeft gegevens al definitief ingevuld
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-900"></div>
                </div>
              )}
            </div>

            {/* Send Payment Reminder Button */}
            <button
              onClick={() => setIsPaymentReminderModalOpen(true)}
              disabled={booking.booking_status !== 'confirmed' || calculateOutstandingBalance() <= 0}
              className="py-2 px-4 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Stuur betalingsherinnering
            </button>

            {/* Cancel Booking Button */}
            <button
              onClick={() => setIsCancelModalOpen(true)}
              disabled={booking.booking_status === 'cancelled'}
              className="py-2 px-4 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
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
            loadBookingDetail()
            loadInvoices()
          }}
        />
      )}

      {/* Payment Reminder Modal */}
      <StandardModal
        isOpen={isPaymentReminderModalOpen}
        title="Betalingsherinnering versturen"
        onClose={() => {
          setIsPaymentReminderModalOpen(false)
          setSelectedDeadline('48 uur')
          setCustomDeadlineValue('')
          setCustomDeadlineUnit('dagen')
        }}
        maxWidth="md"
      >
        <div className="space-y-6">
          <p className="text-gray-700">
            Binnen welk termijn moet de betaling worden gedaan?
          </p>

          {/* Radio Options */}
          <div className="space-y-3">
            {['1 week', '72 uur', '48 uur', '24 uur', 'Anders'].map((option) => (
              <label
                key={option}
                className={`flex items-center p-4 border-2 rounded-lg cursor-pointer transition-colors ${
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
                <span className="text-gray-800 font-medium">{option}</span>
              </label>
            ))}
          </div>

          {/* Custom Deadline Input */}
          {selectedDeadline === 'Anders' && (
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Aantal
                </label>
                <input
                  type="number"
                  min="1"
                  value={customDeadlineValue}
                  onChange={(e) => setCustomDeadlineValue(e.target.value)}
                  placeholder="Bijv. 5"
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400"
                />
              </div>
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Eenheid
                </label>
                <select
                  value={customDeadlineUnit}
                  onChange={(e) => setCustomDeadlineUnit(e.target.value as 'dagen' | 'uur')}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400"
                >
                  <option value="dagen">Dagen</option>
                  <option value="uur">Uur</option>
                </select>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 justify-end pt-4 border-t">
            <button
              onClick={() => {
                setIsPaymentReminderModalOpen(false)
                setSelectedDeadline('48 uur')
                setCustomDeadlineValue('')
                setCustomDeadlineUnit('dagen')
              }}
              className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Annuleren
            </button>
            <button
              onClick={handleSendPaymentReminder}
              disabled={
                isSendingReminder ||
                (selectedDeadline === 'Anders' && (!customDeadlineValue || !customDeadlineUnit))
              }
              className="px-4 py-2 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSendingReminder ? 'Versturen...' : 'Versturen'}
            </button>
          </div>
        </div>
      </StandardModal>

      {/* Payment Modal */}
      <StandardModal
        isOpen={isPaymentModalOpen}
        title={generatedLink ? "Betaallink aangemaakt" : "Betaling toevoegen"}
        onClose={closePaymentModal}
        showCloseButton={!!generatedLink}
        closeButtonText="Sluiten"
        maxWidth="md"
      >
        {generatedLink ? (
          /* Link Generated View */
          <div>
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <Check className="w-8 h-8 text-green-600" />
              </div>
              <p className="text-gray-600">De betaallink is succesvol aangemaakt. Kopieer de link en deel deze met de klant.</p>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">Betaallink</label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={generatedLink}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg bg-gray-50 text-sm"
                />
                <button
                  onClick={copyLinkToClipboard}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                  title="Kopieer link"
                >
                  {linkCopied ? (
                    <Check className="w-5 h-5 text-green-600" />
                  ) : (
                    <Copy className="w-5 h-5 text-gray-600" />
                  )}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Payment Form */
          <div>
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            <div className="space-y-4 mb-6">
              {/* Bedrag */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Bedrag
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">€</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full pl-8 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    placeholder="0.00"
                  />
                </div>
              </div>

              {/* Omschrijving */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Omschrijving
                </label>
                <input
                  type="text"
                  value={paymentDescription}
                  onChange={(e) => setPaymentDescription(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="Restbetaling"
                />
              </div>

              {/* Betaalwijze */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Betaalwijze
                </label>
                <div className="grid grid-cols-2 gap-4">
                  {/* Online Option */}
                  <button
                    type="button"
                    onClick={() => setPaymentProvider('online')}
                    className={`p-4 border-2 rounded-lg transition-all ${
                      paymentProvider === 'online'
                        ? 'border-yellow-400 bg-yellow-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <Link2 className={`w-8 h-8 mx-auto mb-2 ${
                      paymentProvider === 'online' ? 'text-yellow-600' : 'text-gray-400'
                    }`} />
                    <p className={`text-sm font-medium ${
                      paymentProvider === 'online' ? 'text-gray-900' : 'text-gray-600'
                    }`}>
                      Online (Betaallink)
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Klant betaalt via iDEAL/Card</p>
                  </button>

                  {/* Cash Option */}
                  <button
                    type="button"
                    onClick={() => setPaymentProvider('cash')}
                    className={`p-4 border-2 rounded-lg transition-all ${
                      paymentProvider === 'cash'
                        ? 'border-yellow-400 bg-yellow-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <Wallet className={`w-8 h-8 mx-auto mb-2 ${
                      paymentProvider === 'cash' ? 'text-yellow-600' : 'text-gray-400'
                    }`} />
                    <p className={`text-sm font-medium ${
                      paymentProvider === 'cash' ? 'text-gray-900' : 'text-gray-600'
                    }`}>
                      Contant / Overboeking
                    </p>
                    <p className="text-xs text-gray-500 mt-1">Reeds ontvangen</p>
                  </button>
                </div>
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="flex gap-3">
              <button
                onClick={closePaymentModal}
                className="flex-1 py-3 border-2 border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
              >
                Annuleren
              </button>
              <button
                onClick={handleAddPayment}
                disabled={isSubmittingPayment || !paymentAmount}
                className="flex-1 py-3 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmittingPayment ? 'Bezig...' : 'Aanmaken'}
              </button>
            </div>
          </div>
        )}
      </StandardModal>
    </div>
  )
}

