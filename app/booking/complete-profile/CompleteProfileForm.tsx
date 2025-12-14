'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import { Roboto } from 'next/font/google'
import { CheckCircle, ChevronDown, ChevronUp, Info } from 'lucide-react'
import SearchableSelect from '@/components/ui/SearchableSelect'
import { NATIONALITIES } from '@/lib/constants/nationalities'
import { MEDICAL_CONDITIONS } from '@/lib/constants/medical-conditions'

const roboto = Roboto({ 
  subsets: ['latin'], 
  weight: ['300', '400', '500', '700'],
  variable: '--font-roboto',
})

interface BookingPilgrim {
  id: string
  first_name: string | null
  last_name: string | null
  email: string | null
  type: string
  birthdate: string | null
  gender: string | null
  phone: string | null
}

interface Trip {
  id: string
  reisnaam: string | null
  startdatum: string | null
  einddatum: string | null
}

interface RoomSelection {
  room_type_count_id?: string
  room_type?: string
  room_type_label?: string
  quantity?: number
  [key: string]: any
}

interface Booking {
  id: string
  booking_number: string
  total_amount: number
  deposit_amount: number | null
  payment_status: string
  booking_status: string
  organisation_id: string
  room_selection: RoomSelection[] | null
  trip: Trip | null
  booking_pilgrims: BookingPilgrim[] | null
}

interface Organisation {
  id: string
  bedrijfsnaam: string
  adres: string | null
  postcode: string | null
  plaats: string | null
  telefoon: string | null
  email: string | null
}

interface Settings {
  primaryColor: string
  buttonColor: string
  backgroundColor: string
  headerBackgroundColor: string
  logoUrl: string | null
  secondaryColor: string
}

interface PilgrimFormData {
  gender: 'man' | 'vrouw' | ''
  firstName: string
  lastName: string
  birthdate: string
  nationality: string
  email: string
  phone: string
  address: string
  postalCode: string
  city: string
  passportNumber: string
  passportExpiry: string
  passportFile: File | null
  diet: string
  medicalCondition: string[]
  wheelchair: boolean
  useMainBookerData: boolean
  useMainBookerAddress: boolean
  assignedRoom: string
}

interface CompleteProfileFormProps {
  booking: Booking
  token: string
  settings: Settings
  organisation: Organisation
}

export default function CompleteProfileForm({ booking, token, settings, organisation }: CompleteProfileFormProps) {
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [expandedPilgrims, setExpandedPilgrims] = useState<Set<string>>(new Set())
  const [formData, setFormData] = useState<Record<string, PilgrimFormData>>({})
  const [showTooltip, setShowTooltip] = useState<string | null>(null)

  // Get main booker
  const mainBooker = booking.booking_pilgrims?.find((p) => p.type === 'main')
  const customerName = mainBooker
    ? `${mainBooker.first_name || ''} ${mainBooker.last_name || ''}`.trim() || 'Geachte klant'
    : 'Geachte klant'

  const tripName = booking.trip?.reisnaam || 'Reis'

  // Initialize form data for each pilgrim
  useEffect(() => {
    const initialData: Record<string, PilgrimFormData> = {}
    booking.booking_pilgrims?.forEach((pilgrim, index) => {
      const isMainBooker = pilgrim.type === 'main'
      
      initialData[pilgrim.id] = {
        gender: (pilgrim.gender as 'man' | 'vrouw') || '',
        // For main booker: use database values, for co-travelers: use empty strings
        firstName: isMainBooker ? (pilgrim.first_name || '') : '',
        lastName: isMainBooker ? (pilgrim.last_name || '') : '',
        birthdate: pilgrim.birthdate || '',
        nationality: '',
        email: pilgrim.email || '',
        phone: pilgrim.phone || '',
        address: '',
        postalCode: '',
        city: '',
        passportNumber: '',
        passportExpiry: '',
        passportFile: null,
        diet: '',
        medicalCondition: [],
        wheelchair: false,
        useMainBookerData: false, // Default to false so fields are visible
        useMainBookerAddress: false, // Default to false so fields are visible
        assignedRoom: '',
      }
    })
    setFormData(initialData)
    // Expand first pilgrim by default
    if (booking.booking_pilgrims && booking.booking_pilgrims.length > 0) {
      setExpandedPilgrims(new Set([booking.booking_pilgrims[0].id]))
    }
  }, [booking])

  const togglePilgrim = (pilgrimId: string) => {
    const newExpanded = new Set(expandedPilgrims)
    if (newExpanded.has(pilgrimId)) {
      newExpanded.delete(pilgrimId)
    } else {
      newExpanded.add(pilgrimId)
    }
    setExpandedPilgrims(newExpanded)
  }

  const updatePilgrimData = (pilgrimId: string, field: keyof PilgrimFormData, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [pilgrimId]: {
        ...prev[pilgrimId],
        [field]: value,
      },
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Prepare data for submission
    const submissionData = { ...formData }
    
    // Get main booker data
    const mainBookerId = booking.booking_pilgrims?.find((p) => p.type === 'main')?.id
    const mainBookerData = mainBookerId ? submissionData[mainBookerId] : null
    
    // Copy address data from main booker to pilgrims with useMainBookerAddress === true
    if (mainBookerData) {
      Object.keys(submissionData).forEach((pilgrimId) => {
        const pilgrim = submissionData[pilgrimId]
        if (pilgrim.useMainBookerAddress && pilgrimId !== mainBookerId) {
          pilgrim.address = mainBookerData.address
          pilgrim.postalCode = mainBookerData.postalCode
          pilgrim.city = mainBookerData.city
        }
      })
    }
    
    console.log('Form data:', submissionData)
    
    // Simulate API call
    setTimeout(() => {
      setIsSubmitted(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }, 1000)
  }

  // Generate room options from room_selection
  const getRoomOptions = () => {
    if (!booking.room_selection || !Array.isArray(booking.room_selection)) return []
    
    const rooms: string[] = []
    booking.room_selection.forEach((room) => {
      const roomType = room.room_type_label || room.room_type || 'Kamer'
      const quantity = room.quantity || 1
      // Add the room type 'quantity' times (without numbering)
      for (let i = 0; i < quantity; i++) {
        rooms.push(roomType)
      }
    })
    return rooms
  }

  const roomOptions = getRoomOptions()

  // Success View
  if (isSubmitted) {
    return (
      <div 
        className={`min-h-screen flex flex-col w-full ${roboto.className}`}
        style={{ backgroundColor: settings.backgroundColor }}
      >
        {/* 1. HEADER */}
        <header className="relative w-full z-0">
          <div 
            className="w-full h-[600px] flex items-start justify-start pl-8 pt-12 md:pl-20 md:pt-16"
            style={{ backgroundColor: settings.headerBackgroundColor }}
          >
            {settings.logoUrl && (
              <div className="relative w-52 h-20 md:w-64 md:h-[104px]">
                <Image 
                  src={settings.logoUrl}
                  alt="Organisation Logo"
                  fill
                  className="object-contain object-left"
                  priority
                />
              </div>
            )}
          </div>

          <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
            <svg
              className="relative block w-[calc(100%+1.3px)] h-[150px]" 
              data-name="Layer 1"
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 1200 150"
              preserveAspectRatio="none"
            >
              <path
                d="M0,0 L1200,0 L1200,20 Q600,150 0,20 Z"
                style={{ fill: settings.headerBackgroundColor }}
              ></path>
            </svg>
          </div>
        </header>

        {/* 2. MAIN CONTENT */}
        <main className="flex-grow w-full relative z-10">
          <div className="max-w-[896px] mx-auto px-4 sm:px-6 lg:px-8 relative z-30 -mt-[600px] mb-12">
            <div className="bg-white rounded-[32px] shadow-xl p-12 text-center min-h-[500px] flex flex-col justify-center">
              <div className="flex justify-center mb-6">
                <CheckCircle className="w-24 h-24 text-green-500" />
              </div>
              <h1 className="text-3xl font-bold text-gray-900 mb-4">
                Djazaka Allahu khayran!
              </h1>
              <p className="text-lg text-gray-600 leading-relaxed">
                Bedankt voor het invullen van uw gegevens. We hebben alle informatie ontvangen en zullen deze verwerken.
                U ontvangt binnenkort een bevestiging per e-mail.
              </p>
            </div>
          </div>
        </main>

        {/* 3. FOOTER */}
        <footer 
          className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
          style={{ backgroundColor: settings.headerBackgroundColor }}
        >
          <div className="text-center opacity-90">
            <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {organisation.bedrijfsnaam}</p>
            <div className="flex gap-6 text-sm opacity-70 justify-center">
              <span className="hover:underline cursor-pointer">Algemene Voorwaarden</span>
              <span>•</span>
              <span className="hover:underline cursor-pointer">Privacybeleid</span>
              <span>•</span>
              <span className="hover:underline cursor-pointer">Contact</span>
            </div>
          </div>
        </footer>
      </div>
    )
  }

  // Form View
  return (
    <div 
      className={`min-h-screen flex flex-col w-full ${roboto.className}`}
      style={{ backgroundColor: settings.backgroundColor }}
    >
      {/* 1. HEADER */}
      <header className="relative w-full z-0">
        <div 
          className="w-full h-[600px] flex items-start justify-start pl-8 pt-12 md:pl-20 md:pt-16"
          style={{ backgroundColor: settings.headerBackgroundColor }}
        >
          {settings.logoUrl && (
            <div className="relative w-52 h-20 md:w-64 md:h-[104px]">
              <Image 
                src={settings.logoUrl}
                alt="Organisation Logo"
                fill
                className="object-contain object-left"
                priority
              />
            </div>
          )}
        </div>

        <div className="w-full overflow-hidden leading-[0] -mt-[1px]">
          <svg
            className="relative block w-[calc(100%+1.3px)] h-[150px]" 
            data-name="Layer 1"
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 1200 150"
            preserveAspectRatio="none"
          >
            <path
              d="M0,0 L1200,0 L1200,20 Q600,150 0,20 Z"
              style={{ fill: settings.headerBackgroundColor }}
            ></path>
          </svg>
        </div>
      </header>

      {/* 2. MAIN CONTENT */}
      <main className="flex-grow w-full relative z-10">
        <div className="max-w-[896px] mx-auto px-4 sm:px-6 lg:px-8 relative z-30 -mt-[600px] mb-12">
          <form onSubmit={handleSubmit}>
            {/* Welcome Card */}
            <div className="bg-white rounded-[32px] shadow-xl p-8 mb-8">
              <h1 className="text-3xl font-bold text-gray-900 mb-2">
                Welkom, {customerName}
              </h1>
              <p className="text-lg text-gray-600">
                Vul hieronder de gegevens in voor jouw reis naar <span className="font-semibold">{tripName}</span>.
              </p>
            </div>

            {/* Pilgrims List */}
            <div className="space-y-8 mb-8">
              {booking.booking_pilgrims?.map((pilgrim, index) => {
                const isExpanded = expandedPilgrims.has(pilgrim.id)
                const pilgrimData = formData[pilgrim.id] || {} as PilgrimFormData
                const isMain = pilgrim.type === 'main'
                const pilgrimType = pilgrim.birthdate 
                  ? new Date().getFullYear() - new Date(pilgrim.birthdate).getFullYear() >= 18 
                    ? 'Volwassene' 
                    : 'Kind'
                  : 'Volwassene'

                return (
                  <div key={pilgrim.id} className="bg-white rounded-xl shadow-lg overflow-hidden">
                    {/* Accordion Header */}
                    <button
                      type="button"
                      onClick={() => togglePilgrim(pilgrim.id)}
                      className="w-full px-6 py-6 flex items-center justify-between hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-lg font-semibold text-gray-900">
                          Pelgrim {index + 1} ({pilgrimType})
                        </span>
                        {isMain && (
                          <span className="px-2 py-1 text-sm font-medium bg-amber-100 text-amber-800 rounded">
                            Hoofdboeker
                          </span>
                        )}
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5 text-gray-500" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-gray-500" />
                      )}
                    </button>

                    {/* Accordion Content */}
                    {isExpanded && (
                      <div className="px-6 py-6 border-t border-gray-200">
                        <div className="space-y-6">
                          {/* Persoonsgegevens */}
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">Persoonsgegevens</h3>
                            <div className="space-y-4">
                              {/* Geslacht */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Geslacht *
                                </label>
                                <div className="flex gap-12 pt-3">
                                  <label className="flex items-center">
                                    <input
                                      type="radio"
                                      name={`gender-${pilgrim.id}`}
                                      value="man"
                                      checked={pilgrimData.gender === 'man'}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'gender', e.target.value)}
                                      className="mr-2 w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                      required
                                    />
                                    Man
                                  </label>
                                  <label className="flex items-center">
                                    <input
                                      type="radio"
                                      name={`gender-${pilgrim.id}`}
                                      value="vrouw"
                                      checked={pilgrimData.gender === 'vrouw'}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'gender', e.target.value)}
                                      className="mr-2 w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                      required
                                    />
                                    Vrouw
                                  </label>
                                </div>
                              </div>

                              {/* Voornaam */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Voornaam *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.firstName || ''}
                                  onChange={(e) => updatePilgrimData(pilgrim.id, 'firstName', e.target.value)}
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Achternaam */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Achternaam *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.lastName || ''}
                                  onChange={(e) => updatePilgrimData(pilgrim.id, 'lastName', e.target.value)}
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Geboortedatum */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Geboortedatum *
                                </label>
                                <input
                                  type="date"
                                  value={pilgrimData.birthdate || ''}
                                  onChange={(e) => updatePilgrimData(pilgrim.id, 'birthdate', e.target.value)}
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Nationaliteit */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Nationaliteit *
                                </label>
                                <SearchableSelect
                                  value={pilgrimData.nationality || ''}
                                  onChange={(val) => updatePilgrimData(pilgrim.id, 'nationality', val)}
                                  options={NATIONALITIES}
                                  placeholder="Zoek nationaliteit..."
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>
                            </div>
                          </div>

                          {/* Contactgegevens */}
                          <div>
                            <div className="grid grid-cols-[30%_60%] gap-4 items-center mb-4">
                              <h3 className="text-lg font-semibold text-gray-900">Contactgegevens</h3>
                              
                              {!isMain && (
                                <div className="flex items-center gap-2 relative">
                                  <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={pilgrimData.useMainBookerData || false}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'useMainBookerData', e.target.checked)}
                                      className="w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                    />
                                    <span className="text-base text-gray-700">Gebruik gegevens van hoofdboeker</span>
                                  </label>
                                  
                                  {/* Info Icon with Tooltip */}
                                  <div className="relative">
                                    <button
                                      type="button"
                                      onClick={() => setShowTooltip(showTooltip === pilgrim.id ? null : pilgrim.id)}
                                      onMouseEnter={() => setShowTooltip(pilgrim.id)}
                                      onMouseLeave={() => setShowTooltip(null)}
                                      className="focus:outline-none"
                                      aria-label="Meer informatie"
                                    >
                                      <Info className="w-4 h-4 text-gray-400 cursor-help hover:text-gray-600 transition-colors" />
                                    </button>
                                    {(showTooltip === pilgrim.id) && (
                                      <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-50 w-64 md:w-80">
                                        <div className="bg-black/90 text-white text-base p-3 rounded shadow-lg">
                                          Iedere pelgrim krijgt een eigen app-login om tijdens de reis de juiste begeleiding te kunnen krijgen. In het geval van een kind of oudere zonder smartphone, vink dan deze optie aan, zodat de pelgrim aan het app-account van de hoofdboeker wordt gekoppeld.
                                        </div>
                                        {/* Tooltip arrow */}
                                        <div className="absolute left-1/2 -translate-x-1/2 top-full w-0 h-0 border-l-4 border-r-4 border-t-4 border-transparent border-t-black/90"></div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="space-y-4">
                              {(!pilgrimData.useMainBookerData || isMain) && (
                                <>
                                  {/* Email */}
                                  <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                    <label className="text-base font-medium text-gray-700 pt-3">
                                      E-mailadres {isMain ? '*' : ''}
                                    </label>
                                    <input
                                      type="email"
                                      value={pilgrimData.email || ''}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'email', e.target.value)}
                                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                      style={{ borderColor: settings.buttonColor }}
                                      required={isMain}
                                    />
                                  </div>

                                  {/* Mobiel */}
                                  <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                    <label className="text-base font-medium text-gray-700 pt-3">
                                      Mobiel {isMain ? '*' : ''}
                                    </label>
                                    <input
                                      type="tel"
                                      value={pilgrimData.phone || ''}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'phone', e.target.value)}
                                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                      style={{ borderColor: settings.buttonColor }}
                                      required={isMain}
                                    />
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Adresgegevens */}
                          <div>
                            <div className="grid grid-cols-[30%_60%] gap-4 items-center mb-4">
                              <h3 className="text-lg font-semibold text-gray-900">Adresgegevens</h3>
                              
                              {index > 0 && (
                                <div className="flex items-center gap-2">
                                  <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={pilgrimData.useMainBookerAddress || false}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'useMainBookerAddress', e.target.checked)}
                                      className="w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                    />
                                    <span className="text-base text-gray-700">Gebruik dezelfde adresgegevens als de hoofdboeker</span>
                                  </label>
                                </div>
                              )}
                            </div>
                            
                            <div className="space-y-4">
                              {pilgrimData.useMainBookerAddress && index > 0 ? (
                                <div className="text-base text-gray-500 italic">
                                  Adres wordt overgenomen van hoofdboeker
                                </div>
                              ) : (
                                <>
                                  {/* Adres */}
                                  <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                    <label className="text-base font-medium text-gray-700 pt-3">
                                      Adres *
                                    </label>
                                    <input
                                      type="text"
                                      value={pilgrimData.address || ''}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'address', e.target.value)}
                                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                      style={{ borderColor: settings.buttonColor }}
                                      required
                                    />
                                  </div>

                                  {/* Postcode */}
                                  <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                    <label className="text-base font-medium text-gray-700 pt-3">
                                      Postcode *
                                    </label>
                                    <input
                                      type="text"
                                      value={pilgrimData.postalCode || ''}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'postalCode', e.target.value)}
                                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                      style={{ borderColor: settings.buttonColor }}
                                      required
                                    />
                                  </div>

                                  {/* Woonplaats */}
                                  <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                    <label className="text-base font-medium text-gray-700 pt-3">
                                      Woonplaats *
                                    </label>
                                    <input
                                      type="text"
                                      value={pilgrimData.city || ''}
                                      onChange={(e) => updatePilgrimData(pilgrim.id, 'city', e.target.value)}
                                      className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                      style={{ borderColor: settings.buttonColor }}
                                      required
                                    />
                                  </div>
                                </>
                              )}
                            </div>
                          </div>

                          {/* Documenten */}
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">Paspoort</h3>
                            <div className="space-y-4">
                              {/* Paspoortnummer */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Paspoortnummer *
                                </label>
                                <input
                                  type="text"
                                  value={pilgrimData.passportNumber || ''}
                                  onChange={(e) => updatePilgrimData(pilgrim.id, 'passportNumber', e.target.value)}
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Vervaldatum */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Vervaldatum *
                                </label>
                                <input
                                  type="date"
                                  value={pilgrimData.passportExpiry || ''}
                                  onChange={(e) => updatePilgrimData(pilgrim.id, 'passportExpiry', e.target.value)}
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  required
                                />
                              </div>

                              {/* Upload paspoort */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Kopie paspoort
                                </label>
                                <div className="relative">
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    onChange={(e) => updatePilgrimData(pilgrim.id, 'passportFile', e.target.files?.[0] || null)}
                                    className="hidden"
                                    id={`passport-upload-${pilgrim.id}`}
                                  />
                                  <label
                                    htmlFor={`passport-upload-${pilgrim.id}`}
                                    className="w-full px-4 py-3 border-2 rounded-lg cursor-pointer flex items-center justify-center font-semibold transition-colors hover:opacity-90"
                                    style={{ 
                                      borderColor: settings.buttonColor,
                                      color: settings.buttonColor,
                                      backgroundColor: 'transparent'
                                    }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.backgroundColor = settings.buttonColor + '15'
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.backgroundColor = 'transparent'
                                    }}
                                  >
                                    {pilgrimData.passportFile 
                                      ? `✓ ${pilgrimData.passportFile.name}` 
                                      : 'Bestand kiezen'}
                                  </label>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Medisch */}
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-4">Medische en bijzondere behoeften</h3>
                            <div className="space-y-4">
                              {/* Medische aandoeningen */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Medische aandoeningen
                                </label>
                                <SearchableSelect
                                  value={pilgrimData.medicalCondition || []}
                                  onChange={(val) => updatePilgrimData(pilgrim.id, 'medicalCondition', val)}
                                  options={MEDICAL_CONDITIONS}
                                  placeholder="Zoek aandoening..."
                                  className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                                  style={{ borderColor: settings.buttonColor }}
                                  openUpwards={true}
                                  isMulti={true}
                                />
                              </div>

                              {/* Rolstoelgebruik */}
                              <div className="grid grid-cols-[30%_60%] gap-4 items-start">
                                <label className="text-base font-medium text-gray-700 pt-3">
                                  Rolstoelgebruik
                                </label>
                                <div className="flex gap-12 pt-3">
                                  <label className="flex items-center">
                                    <input
                                      type="radio"
                                      name={`wheelchair-${pilgrim.id}`}
                                      value="false"
                                      checked={!pilgrimData.wheelchair}
                                      onChange={() => updatePilgrimData(pilgrim.id, 'wheelchair', false)}
                                      className="mr-2 w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                    />
                                    Nee
                                  </label>
                                  <label className="flex items-center">
                                    <input
                                      type="radio"
                                      name={`wheelchair-${pilgrim.id}`}
                                      value="true"
                                      checked={pilgrimData.wheelchair}
                                      onChange={() => updatePilgrimData(pilgrim.id, 'wheelchair', true)}
                                      className="mr-2 w-4 h-4"
                                      style={{ accentColor: settings.buttonColor }}
                                    />
                                    Ja
                                  </label>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Room Assignment Section */}
            {roomOptions.length > 0 && (
              <div className="bg-white rounded-xl shadow-lg p-6 mb-6">
                <h2 className="text-2xl font-semibold text-gray-900 mb-6">
                  Wie slaapt in welke kamer?
                </h2>
                <div className="space-y-4">
                  {booking.booking_pilgrims?.map((pilgrim) => {
                    const pilgrimData = formData[pilgrim.id] || {} as PilgrimFormData
                    const pilgrimName = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.trim() || `Pelgrim ${pilgrim.id.slice(0, 8)}`
                    
                    return (
                      <div key={pilgrim.id} className="grid grid-cols-[30%_60%] gap-4 items-start">
                        <label className="text-base font-medium text-gray-700 pt-3">
                          {pilgrimName}:
                        </label>
                        <select
                          value={pilgrimData.assignedRoom || ''}
                          onChange={(e) => updatePilgrimData(pilgrim.id, 'assignedRoom', e.target.value)}
                          className="w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-amber-500 focus:border-transparent"
                          style={{ borderColor: settings.buttonColor }}
                        >
                          <option value="">Selecteer kamer</option>
                          {roomOptions.map((room, idx) => (
                            <option key={idx} value={room}>
                              {room}
                            </option>
                          ))}
                        </select>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {/* Submit Button */}
            <div className="flex justify-center mt-8">
              <button
                type="submit"
                className="w-full max-w-md py-4 px-6 rounded-xl font-bold text-lg text-white transition-colors hover:brightness-95"
                style={{ backgroundColor: settings.buttonColor }}
              >
                Gegevens opslaan
              </button>
            </div>
          </form>
        </div>
      </main>

      {/* 3. FOOTER */}
      <footer 
        className="w-full h-[200px] flex flex-col items-center justify-center text-white relative z-10 mt-auto"
        style={{ backgroundColor: settings.headerBackgroundColor }}
      >
        <div className="text-center opacity-90">
          <p className="font-medium mb-4 text-lg">&copy; {new Date().getFullYear()} {organisation.bedrijfsnaam}</p>
          <div className="flex gap-6 text-sm opacity-70 justify-center">
            <span className="hover:underline cursor-pointer">Algemene Voorwaarden</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Privacybeleid</span>
            <span>•</span>
            <span className="hover:underline cursor-pointer">Contact</span>
          </div>
        </div>
      </footer>
    </div>
  )
}
