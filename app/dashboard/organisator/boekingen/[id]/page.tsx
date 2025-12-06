'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { Calendar, User, Mail, Phone, ChevronRight, MoreVertical } from 'lucide-react'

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
      first_name: string | null
      last_name: string | null
      email: string | null
      phone: string | null
      type: string
    }>
    notes: Array<{
      id: string
      note_text: string
      created_at: string
      updated_at: string
      author_name: string
      author_id: string | null
    }>
  }
}

export default function BookingDetailPage() {
  const params = useParams()
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [bookingDetail, setBookingDetail] = useState<BookingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showNoteMenu, setShowNoteMenu] = useState<string | null>(null)

  // Close note menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showNoteMenu && !(event.target as Element).closest('.note-menu-container')) {
        setShowNoteMenu(null)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [showNoteMenu])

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

  useEffect(() => {
    if (!user?.organisatie_id || !bookingId) return

    const loadBookingDetail = async () => {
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
        setBookingDetail(data)
      } catch (error: any) {
        console.error('Error loading booking detail:', error)
        setError(error.message || 'Er is een fout opgetreden bij het laden van de boeking')
      } finally {
        setLoading(false)
      }
    }

    loadBookingDetail()
  }, [user, bookingId])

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
          <button className="bg-yellow-400 text-black font-medium px-4 py-2 rounded hover:bg-yellow-500 transition-colors">
            Bekijk factuur
          </button>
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
              <div className="flex items-center gap-2 text-gray-900">
                <Calendar className="w-5 h-5" />
                <span>
                  {formatDate(trip.startdatum)} t/m {formatDate(trip.einddatum)}
                </span>
              </div>
              {trip.guide_name && (
                <div className="flex items-center gap-2 text-gray-900">
                  <User className="w-5 h-5" />
                  <span>{trip.guide_name}</span>
                </div>
              )}
              {!trip.guide_name && (
                <div className="flex items-center gap-2 text-gray-900">
                  <User className="w-5 h-5" />
                  <span>Geen begeleider</span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Producten Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <h2 className="text-xl font-semibold mb-4 text-gray-800">Producten</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-base font-medium text-gray-500">Product</th>
                  <th className="text-center py-3 px-4 text-base font-medium text-gray-500">Aantal</th>
                  <th className="text-right py-3 px-4 text-base font-medium text-gray-500">Prijs</th>
                  <th className="text-right py-3 px-4 text-base font-medium text-gray-500">Subtotaal</th>
                </tr>
              </thead>
              <tbody>
                {/* Room Selections */}
                {booking.room_selection && Array.isArray(booking.room_selection) && booking.room_selection.map((room: any, index: number) => {
                  const roomType = room.room_type_label || room.room_type || 'Onbekend kamertype'
                  const quantity = room.quantity || 1
                  const pricePerPerson = room.price_per_person || 0
                  const subtotal = quantity * pricePerPerson
                  const productName = trip ? `${trip.reisnaam} - ${roomType}` : roomType

                  return (
                    <tr key={`room-${index}`} className="border-b border-gray-100">
                      <td className="py-4 px-4 text-gray-900">{productName}</td>
                      <td className="py-4 px-4 text-gray-900 text-center">{quantity}</td>
                      <td className="py-4 px-4 text-gray-900 text-right">{formatCurrency(pricePerPerson)}</td>
                      <td className="py-4 px-4 text-gray-900 text-right font-medium">{formatCurrency(subtotal)}</td>
                    </tr>
                  )
                })}

                {/* Extras Selections */}
                {booking.extras_selection && Array.isArray(booking.extras_selection) && booking.extras_selection.map((extra: any, index: number) => {
                  const extraName = extra.extra_name || extra.name || 'Onbekende extra'
                  const quantity = extra.quantity || 1
                  const pricePerPerson = extra.price_per_person || extra.unit_price || 0
                  const priceType = extra.price_type || 'per_person'
                  const subtotal = priceType === 'per_booking' ? pricePerPerson : (quantity * pricePerPerson)

                  return (
                    <tr key={`extra-${index}`} className="border-b border-gray-100">
                      <td className="py-4 px-4 text-gray-900">{extraName}</td>
                      <td className="py-4 px-4 text-gray-900 text-center">{quantity}</td>
                      <td className="py-4 px-4 text-gray-900 text-right">{formatCurrency(pricePerPerson)}</td>
                      <td className="py-4 px-4 text-gray-900 text-right font-medium">{formatCurrency(subtotal)}</td>
                    </tr>
                  )
                })}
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
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500">Groep</th>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {booking.pilgrims.map((pilgrim) => (
                      <tr
                        key={pilgrim.id}
                        className="border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer"
                        onClick={() => {
                          // TODO: Navigate to pilgrim detail page
                          console.log('Navigate to pilgrim:', pilgrim.id)
                        }}
                      >
                        <td className="py-3 px-4">
                          <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center">
                            <User className="w-5 h-5 text-gray-600" />
                          </div>
                        </td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.first_name || '-'}</td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.last_name || '-'}</td>
                        <td className="py-3 px-4 text-gray-900">{pilgrim.email || '-'}</td>
                        <td className="py-3 px-4 text-gray-900">Groep 1</td>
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

        {/* Notities Card */}
        <div className="bg-white rounded-xl shadow-sm p-6 mb-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold text-gray-800">Notities</h2>
            <button className="bg-yellow-400 text-black font-medium px-4 py-2 rounded hover:bg-yellow-500 transition-colors">
              Nieuw
            </button>
          </div>
          <div className="space-y-4">
            {booking.notes && booking.notes.length > 0 ? (
              booking.notes.map((note) => (
                <div key={note.id} className="border border-gray-200 rounded-lg p-4 bg-gray-50 relative">
                  <p className="text-gray-900 mb-3 whitespace-pre-wrap">{note.note_text}</p>
                  <div className="flex justify-between items-center">
                    <div className="text-xs text-gray-500 italic">
                      {note.author_name} - {formatDateTime(note.created_at)}
                    </div>
                    <div className="relative note-menu-container">
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          setShowNoteMenu(showNoteMenu === note.id ? null : note.id)
                        }}
                        className="p-1 hover:bg-gray-200 rounded"
                      >
                        <MoreVertical className="w-4 h-4 text-gray-600" />
                      </button>
                      {showNoteMenu === note.id && (
                        <div className="absolute right-0 mt-1 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-10">
                          <button 
                            onClick={(e) => {
                              e.stopPropagation()
                              // TODO: Implement edit
                              setShowNoteMenu(null)
                            }}
                            className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          >
                            Bewerken
                          </button>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation()
                              // TODO: Implement create action
                              setShowNoteMenu(null)
                            }}
                            className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                          >
                            Actie aanmaken
                          </button>
                          <button 
                            onClick={(e) => {
                              e.stopPropagation()
                              // TODO: Implement delete
                              setShowNoteMenu(null)
                            }}
                            className="block w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-gray-100"
                          >
                            Verwijderen
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-gray-900">Geen notities</div>
            )}
          </div>
        </div>

        {/* Footer - Cancel Booking Button */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <button className="w-full py-3 border-2 border-red-600 text-red-600 font-medium rounded-lg hover:bg-red-50 transition-colors">
            Boeking annuleren
          </button>
        </div>
      </div>
    </div>
  )
}

