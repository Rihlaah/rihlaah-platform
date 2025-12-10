'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import StandardModal from '@/components/ui/StandardModal'
import { Download, Printer, Mail, FileText, ArrowLeft } from 'lucide-react'
import Image from 'next/image'
import { toPng } from 'html-to-image'
import { jsPDF } from 'jspdf'

interface InvoiceData {
  invoice: {
    id: string
    invoice_number: string
    type: string
    created_at: string
    updated_at: string
  }
  booking: {
    id: string
    booking_number: string
    total_amount: number
    room_selection: any[]
    extras_selection: any[]
    created_at: string
  }
  customer: {
    first_name: string | null
    last_name: string | null
    email: string | null
    phone: string | null
  } | null
  organisation: {
    id: string
    bedrijfsnaam: string
    adres: string | null
    postcode: string | null
    plaats: string | null
    telefoon: string | null
    email: string | null
    kvk_nummer: string | null
    btw_nummer: string | null
    bankrekening: string | null
  }
  branding: {
    logo_url: string | null
    button_color: string | null
  }
  amounts: {
    total: number
    btw_percentage: number
    btw_amount: number
  }
  refund_total: number | null
  trip: {
    id: string
    reisnaam: string
  } | null
  invoice_date: string
}

export default function InvoicePage() {
  const params = useParams()
  const router = useRouter()
  const bookingId = params.id as string

  const [user, setUser] = useState<any>(null)
  const [invoiceData, setInvoiceData] = useState<InvoiceData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [isInvoiceNumberModalOpen, setIsInvoiceNumberModalOpen] = useState(false)
  const [newInvoiceNumber, setNewInvoiceNumber] = useState('')
  const [isUpdatingInvoiceNumber, setIsUpdatingInvoiceNumber] = useState(false)

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }
        setUser(authUser)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      }
    }
    getUser()
  }, [router])

  useEffect(() => {
    if (user) {
      loadInvoiceData()
    }
  }, [user, bookingId])

  const loadInvoiceData = async () => {
    try {
      setLoading(true)
      setError(null)

      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      // Get invoice_id from query params if present
      const searchParams = new URLSearchParams(window.location.search)
      const invoiceId = searchParams.get('invoice_id')
      const url = invoiceId
        ? `/api/organizer/bookings/${bookingId}/invoice?invoice_id=${invoiceId}`
        : `/api/organizer/bookings/${bookingId}/invoice`

      const response = await fetch(url, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      const data = await response.json()
      setInvoiceData(data)
      setNewInvoiceNumber(data.invoice.invoice_number)
    } catch (error: any) {
      console.error('Error loading invoice data:', error)
      setError(error.message || 'Er is een fout opgetreden bij het laden van de factuur')
    } finally {
      setLoading(false)
    }
  }

  const handlePrint = () => {
    window.print()
  }

  const handleDownloadPDF = async () => {
    const element = document.getElementById('invoice-paper')
    if (!element) {
      alert('Factuur element niet gevonden')
      return
    }

    try {
      // Toon loading state indien gewenst (optioneel)
      document.body.style.cursor = 'wait'

      // 1. Genereer een hoge kwaliteit PNG van de DOM node
      // We gebruiken de browser rendering, dus lab() kleuren en styles werken gewoon.
      const dataUrl = await toPng(element, { 
        quality: 0.95,
        pixelRatio: 2, // Voor scherpe tekst
        backgroundColor: '#ffffff' // Zorgt voor witte achtergrond, voorkomt transparantie issues
      })

      // 2. Initialiseer PDF (A4 formaat)
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4'
      })

      // 3. Bereken afmetingen om de afbeelding passend te maken op A4 (Scale to Fit)
      const pdfWidth = pdf.internal.pageSize.getWidth()
      const pdfHeight = pdf.internal.pageSize.getHeight()
      const imgProps = pdf.getImageProperties(dataUrl)

      // Bereken de ratio om de afbeelding passend te maken
      // We kiezen de kleinste ratio zodat hij zowel in de breedte als hoogte past
      const widthRatio = pdfWidth / imgProps.width
      const heightRatio = pdfHeight / imgProps.height
      const ratio = Math.min(widthRatio, heightRatio)

      const finalWidth = imgProps.width * ratio
      const finalHeight = imgProps.height * ratio

      // Centreer eventueel horizontaal (optioneel, maar netjes)
      const x = (pdfWidth - finalWidth) / 2
      const y = 0 // Begin bovenaan

      // 4. Voeg afbeelding toe met berekende dimensies
      pdf.addImage(dataUrl, 'PNG', x, y, finalWidth, finalHeight)
      pdf.save(`factuur-${invoiceData?.invoice.invoice_number || 'concept'}.pdf`)
    } catch (error) {
      console.error('Fout bij genereren PDF:', error)
      alert('Het is niet gelukt de PDF te genereren. Probeer het opnieuw.')
    } finally {
      document.body.style.cursor = 'default'
    }
  }

  const handleUpdateInvoiceNumber = async () => {
    if (!newInvoiceNumber.trim()) {
      alert('Factuurnummer mag niet leeg zijn')
      return
    }

    try {
      setIsUpdatingInvoiceNumber(true)

      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const response = await fetch(`/api/organizer/bookings/${bookingId}/invoice`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ invoice_number: newInvoiceNumber.trim() }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      await loadInvoiceData()
      setIsInvoiceNumberModalOpen(false)
    } catch (error: any) {
      console.error('Error updating invoice number:', error)
      alert(error.message || 'Er is een fout opgetreden bij het bijwerken van het factuurnummer')
    } finally {
      setIsUpdatingInvoiceNumber(false)
    }
  }

  const formatCurrency = (amount: number) => {
    const isCreditNote = invoiceData?.invoice.type === 'credit_note'
    const displayAmount = isCreditNote ? -Math.abs(amount) : amount
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(displayAmount)
  }

  // Convert color to hex format for PDF compatibility
  const convertColorToHex = (color: string | null): string => {
    if (!color) return '#b38944'
    
    // If already hex, return as is
    if (color.startsWith('#')) {
      return color
    }
    
    // If it's a modern color function (lab, oklab, etc.), convert to hex
    try {
      // Create a temporary element to compute the color
      const tempDiv = document.createElement('div')
      tempDiv.style.position = 'absolute'
      tempDiv.style.visibility = 'hidden'
      tempDiv.style.color = color
      document.body.appendChild(tempDiv)
      
      // Force a reflow to ensure the style is applied
      void tempDiv.offsetHeight
      
      const computedColor = window.getComputedStyle(tempDiv).color
      document.body.removeChild(tempDiv)
      
      // Convert rgb/rgba to hex
      const rgbMatch = computedColor.match(/\d+/g)
      if (rgbMatch && rgbMatch.length >= 3) {
        const r = parseInt(rgbMatch[0]).toString(16).padStart(2, '0')
        const g = parseInt(rgbMatch[1]).toString(16).padStart(2, '0')
        const b = parseInt(rgbMatch[2]).toString(16).padStart(2, '0')
        return `#${r}${g}${b}`
      }
    } catch (e) {
      console.warn('Error converting color:', e, 'Color value:', color)
    }
    
    // Fallback to default
    return '#b38944'
  }

  // Convert buttonColor to hex when invoiceData is loaded
  const buttonColor = invoiceData 
    ? convertColorToHex(invoiceData.branding.button_color)
    : '#b38944'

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

  if (error || !invoiceData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="container mx-auto px-4 py-8">
          <div className="text-center text-red-600">
            {error || 'Factuur niet gevonden'}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 print:bg-white">
      <div className="print:hidden">
        <OrganisatorHeader />
      </div>
      
      <div className="container mx-auto px-4 py-8 print:p-0 print:m-0 print:w-full print:max-w-none">
        {/* Back button */}
        <button
          onClick={() => router.push(`/dashboard/organisator/boekingen/${bookingId}`)}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-6 transition-colors no-print"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Terug naar boeking</span>
        </button>

        {/* Main content with invoice and sidebar */}
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Invoice Paper */}
          <div className="flex-1">
            <div
              id="invoice-paper"
              className="bg-white shadow-xl rounded-lg p-12 print:shadow-none print:rounded-none print:text-sm print:m-0 print:w-full flex flex-col print:min-h-[297mm] print:h-[297mm] print:overflow-hidden print:px-8 print:pt-8 print:pb-4"
              style={{
                maxWidth: '210mm',
                minHeight: '297mm',
                margin: '0 auto',
              }}
            >
              {/* Content Wrapper */}
              <div>
                {/* Header */}
                <div className="flex justify-between items-start mb-8 print:mb-4">
                {/* Logo */}
                <div className="flex-1">
                  {invoiceData.branding.logo_url && (
                    <div className="relative w-96 h-40 mb-4">
                      <Image
                        src={invoiceData.branding.logo_url}
                        alt={invoiceData.organisation.bedrijfsnaam}
                        fill
                        className="object-contain object-left"
                      />
                    </div>
                  )}
                  {!invoiceData.branding.logo_url && (
                    <h2 className="text-2xl font-bold mb-2">{invoiceData.organisation.bedrijfsnaam}</h2>
                  )}
                  
                  {/* Organisation Address */}
                  <div className="text-base text-gray-600 space-y-1">
                    {invoiceData.organisation.adres && (
                      <div>{invoiceData.organisation.adres}</div>
                    )}
                    {invoiceData.organisation.postcode && invoiceData.organisation.plaats && (
                      <div>{invoiceData.organisation.postcode} {invoiceData.organisation.plaats}</div>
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
                  <h1
                    className="text-3xl font-bold mb-4"
                    style={{ color: buttonColor }}
                  >
                    {invoiceData.invoice.type === 'credit_note' ? 'CREDITNOTA' : 'FACTUUR'}
                  </h1>
                  <div className="text-base text-gray-600 space-y-1">
                    <div>Datum {invoiceData.invoice_date}</div>
                    <div>{invoiceData.invoice.type === 'credit_note' ? 'Creditnota' : 'Factuurnr'} {invoiceData.invoice.invoice_number}</div>
                    <div>Boekingnr {invoiceData.booking.booking_number}</div>
                  </div>
                </div>
              </div>

              {/* Customer Info */}
              {invoiceData.customer && (
                <div className="mb-8 print:mb-4">
                  <h3 className="text-base font-semibold text-gray-700 mb-2">Aan</h3>
                  <div className="text-base text-gray-600">
                    {invoiceData.customer.first_name && invoiceData.customer.last_name && (
                      <div>{invoiceData.customer.first_name} {invoiceData.customer.last_name}</div>
                    )}
                    {invoiceData.customer.email && (
                      <div>{invoiceData.customer.email}</div>
                    )}
                    {invoiceData.customer.phone && (
                      <div>{invoiceData.customer.phone}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Products Table */}
              <div className="mb-8 print:mb-4">
                <table className="w-full">
                  <thead>
                    <tr className="border-b" style={{ borderBottomColor: buttonColor }}>
                      <th className="text-left py-3 px-4 text-base font-medium text-gray-500">Product</th>
                      <th className="text-center py-3 px-4 text-base font-medium text-gray-500">Aantal</th>
                      <th className="text-right py-3 px-4 text-base font-medium text-gray-500">Prijs</th>
                      <th className="text-right py-3 px-4 text-base font-medium text-gray-500">Totaal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceData.invoice.type === 'credit_note' && invoiceData.refund_total ? (
                      /* Credit Note: Single refund line */
                      <tr className="border-b border-gray-100">
                        <td className="py-4 px-4 text-gray-900">Restitutie inzake annulering</td>
                        <td className="py-4 px-4 text-gray-900 text-center">1</td>
                        <td className="py-4 px-4 text-gray-900 text-right">{formatCurrency(invoiceData.refund_total)}</td>
                        <td className="py-4 px-4 text-gray-900 text-right font-medium">{formatCurrency(invoiceData.refund_total)}</td>
                      </tr>
                    ) : (
                      /* Invoice: Original booking products */
                      <>
                        {/* Room Selections */}
                        {invoiceData.booking.room_selection && Array.isArray(invoiceData.booking.room_selection) && 
                          invoiceData.booking.room_selection.map((room: any, index: number) => {
                            const roomTypeLabel = room.room_type_label || 'Kamer'
                            const quantity = room.quantity || 1
                            const unitPrice = room.unit_price_per_person || 0
                            const total = quantity * unitPrice

                            // Product name: combine trip name with room type label if trip is available
                            const productName = invoiceData.trip && invoiceData.trip.reisnaam 
                              ? `${invoiceData.trip.reisnaam} - ${roomTypeLabel}`
                              : roomTypeLabel

                            return (
                              <tr key={`room-${index}`} className="border-b border-gray-100">
                                <td className="py-4 px-4 text-gray-900">{productName}</td>
                                <td className="py-4 px-4 text-gray-900 text-center">{quantity}</td>
                                <td className="py-4 px-4 text-gray-900 text-right">{formatCurrency(unitPrice)}</td>
                                <td className="py-4 px-4 text-gray-900 text-right font-medium">{formatCurrency(total)}</td>
                              </tr>
                            )
                          })
                        }

                        {/* Extras Selections */}
                        {invoiceData.booking.extras_selection && Array.isArray(invoiceData.booking.extras_selection) && 
                          invoiceData.booking.extras_selection.map((extra: any, index: number) => {
                            const extraName = extra.name || extra.extra_name || 'Extra'
                            const quantity = extra.quantity || 1
                            const unitPrice = extra.unit_price || extra.price_per_person || 0
                            const total = extra.total_price || (quantity * unitPrice)

                            return (
                              <tr key={`extra-${index}`} className="border-b border-gray-100">
                                <td className="py-4 px-4 text-gray-900">{extraName}</td>
                                <td className="py-4 px-4 text-gray-900 text-center">{quantity}</td>
                                <td className="py-4 px-4 text-gray-900 text-right">{formatCurrency(unitPrice)}</td>
                                <td className="py-4 px-4 text-gray-900 text-right font-medium">{formatCurrency(total)}</td>
                              </tr>
                            )
                          })
                        }
                      </>
                    )}
                  </tbody>
                </table>
              </div>

                {/* Totals */}
                <div className="flex justify-end mb-8 print:mb-4">
                  <div className="w-64 space-y-2">
                    <div className="flex justify-between text-lg font-bold text-gray-900">
                      <span>Totaal</span>
                      <span>{formatCurrency(invoiceData.amounts.total)}</span>
                    </div>
                    <div className="flex justify-between text-gray-700">
                      <span>Waarvan {invoiceData.amounts.btw_percentage}% BTW</span>
                      <span>{formatCurrency(invoiceData.amounts.btw_amount)}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-auto text-center text-base text-gray-600 space-y-2">
                {invoiceData.organisation.email && (
                  <div>
                    Voor vragen over deze {invoiceData.invoice.type === 'credit_note' ? 'creditnota' : 'factuur'} kunt u contact opnemen via {invoiceData.organisation.email}.
                  </div>
                )}
                <div
                  className="text-4xl font-medium mt-6"
                  style={{ color: buttonColor }}
                >
                  اللَّهُمَّ تَقَبَّلْ عُمْرَتَكُم وَاسْتَجِب دُعَاءَكُم
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar Actions */}
          <div className="lg:w-64 no-print">
            <div className="bg-white rounded-lg shadow-md p-6 sticky top-8">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Acties</h3>
              <div className="space-y-3">
                <button
                  onClick={handleDownloadPDF}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors bg-yellow-400 text-black hover:bg-yellow-500"
                >
                  <Download className="w-5 h-5" />
                  Download PDF
                </button>
                <button
                  onClick={handlePrint}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors bg-yellow-400 text-black hover:bg-yellow-500"
                >
                  <Printer className="w-5 h-5" />
                  Print
                </button>
                <button
                  onClick={() => setIsInvoiceNumberModalOpen(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors bg-yellow-400 text-black hover:bg-yellow-500"
                >
                  <FileText className="w-5 h-5" />
                  Facnr. invullen
                </button>
                <button
                  disabled
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg font-medium transition-colors bg-gray-300 text-gray-500 cursor-not-allowed"
                  title="Komt binnenkort"
                >
                  <Mail className="w-5 h-5" />
                  Verstuur naar klant
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Invoice Number Modal */}
      <StandardModal
        isOpen={isInvoiceNumberModalOpen}
        title="Factuurnummer aanpassen"
        onClose={() => setIsInvoiceNumberModalOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Factuurnummer
            </label>
            <input
              type="text"
              value={newInvoiceNumber}
              onChange={(e) => setNewInvoiceNumber(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-500 focus:border-transparent"
              placeholder="Bijv. FACT-2025-001"
            />
          </div>
          <div className="flex justify-end gap-3 pt-4">
            <button
              onClick={() => setIsInvoiceNumberModalOpen(false)}
              className="px-6 py-2 text-gray-600 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium transition-colors"
            >
              Annuleren
            </button>
            <button
              onClick={handleUpdateInvoiceNumber}
              disabled={isUpdatingInvoiceNumber}
              className="px-6 py-2 bg-yellow-400 text-black rounded-lg font-medium transition-colors hover:bg-yellow-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isUpdatingInvoiceNumber ? 'Opslaan...' : 'Opslaan'}
            </button>
          </div>
        </div>
      </StandardModal>
    </div>
  )
}

