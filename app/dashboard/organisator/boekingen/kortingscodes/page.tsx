'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import { tripService } from '@/lib/database'
import { getDiscountCodes, upsertDiscountCode, deleteDiscountCode } from '@/lib/actions/organizer/discount-codes'
import type { DiscountCodeWithTrips, Trip, DiscountCodeFormData } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import StandardModal from '@/components/ui/StandardModal'
import DiscountCodeModal from '@/components/DiscountCodeModal'
import { toast } from 'sonner'

export default function KortingscodesPage() {
  const [user, setUser] = useState<any>(null)
  const [discountCodes, setDiscountCodes] = useState<DiscountCodeWithTrips[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingCode, setEditingCode] = useState<DiscountCodeWithTrips | null>(null)
  const [saving, setSaving] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const userData = await userService.getById(authUser.id)
        if (!userData) {
          router.push('/login')
          return
        }

        setUser(userData)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      }
    }

    getUser()
  }, [router])

  useEffect(() => {
    if (user?.organisatie_id) {
      fetchData()
    }
  }, [user])

  const fetchData = async () => {
    if (!user?.organisatie_id) return

    try {
      setLoading(true)
      setError(null)

      // Fetch discount codes
      const codesResult = await getDiscountCodes(user.organisatie_id)
      if (!codesResult.success) {
        throw new Error(codesResult.error || 'Fout bij ophalen van kortingscodes')
      }
      setDiscountCodes(codesResult.data || [])

      // Fetch trips for the modal
      const tripsData = await tripService.getByOrganisatieId(user.organisatie_id)
      setTrips(tripsData || [])
    } catch (error: any) {
      console.error('Error fetching data:', error)
      setError(error.message || 'Er is een fout opgetreden bij het ophalen van de gegevens.')
    } finally {
      setLoading(false)
    }
  }

  const handleRowClick = (code: DiscountCodeWithTrips) => {
    setEditingCode(code)
    setShowModal(true)
  }

  const handleNewCode = () => {
    setEditingCode(null)
    setShowModal(true)
  }

  const handleModalClose = () => {
    setShowModal(false)
    setEditingCode(null)
  }

  const handleSave = async (formData: DiscountCodeFormData) => {
    if (!user?.organisatie_id) return

    try {
      setSaving(true)
      const result = await upsertDiscountCode(
        formData,
        user.organisatie_id,
        editingCode?.id
      )

      if (!result.success) {
        throw new Error(result.error || 'Fout bij opslaan van kortingscode')
      }

      // Refresh data
      await fetchData()
      handleModalClose()
    } catch (error: any) {
      console.error('Error saving discount code:', error)
      setError(error.message || 'Er is een fout opgetreden bij het opslaan.')
    } finally {
      setSaving(false)
    }
  }

  const filteredCodes = discountCodes.filter((code) => {
    if (!searchTerm.trim()) return true
    const search = searchTerm.toLowerCase().trim()
    return code.code.toLowerCase().includes(search)
  })

  const getStatusBadge = (code: DiscountCodeWithTrips) => {
    // Normalize dates to start of day (00:00:00) for date-only comparison
    const normalizeToStartOfDay = (date: Date): Date => {
      const normalized = new Date(date)
      normalized.setHours(0, 0, 0, 0)
      return normalized
    }

    const now = normalizeToStartOfDay(new Date())
    const startsAt = code.starts_at ? normalizeToStartOfDay(new Date(code.starts_at)) : null
    const expiresAt = code.expires_at ? normalizeToStartOfDay(new Date(code.expires_at)) : null

    // Priority 1: Gedeactiveerd (Master Switch)
    // If is_active is false, always show as deactivated, regardless of dates
    if (code.is_active === false) {
      return { label: 'Gedeactiveerd', color: 'bg-gray-200 text-gray-700' }
    }

    // Priority 2: Verlopen
    // Check if today is after the expiration date
    if (expiresAt && now > expiresAt) {
      return { label: 'Verlopen', color: 'bg-gray-100 text-gray-800' }
    }

    // Priority 3: Limiet bereikt
    if (code.max_uses !== null && code.used_count >= code.max_uses) {
      return { label: 'Limiet bereikt', color: 'bg-red-100 text-red-800' }
    }

    // Priority 4: Ingepland
    // Check if today is before the start date (today is NOT included)
    if (startsAt && now < startsAt) {
      return { label: 'Ingepland', color: 'bg-blue-100 text-blue-800' }
    }

    // Priority 5: Actief (default if none of the above apply)
    // This includes: today >= startDate AND today <= endDate
    return { label: 'Actief', color: 'bg-green-100 text-green-800' }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '-'
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    })
  }

  const formatDiscount = (code: DiscountCodeWithTrips) => {
    if (code.discount_type === 'fixed') {
      const amount = new Intl.NumberFormat('nl-NL', {
        style: 'currency',
        currency: 'EUR',
      }).format(code.value)
      const scope = code.discount_scope === 'per_pax' ? ' p.p.' : ' totaal'
      return `${amount}${scope}`
    } else {
      return `${code.value}%`
    }
  }

  const calculateTotalSaved = (code: DiscountCodeWithTrips) => {
    if (code.discount_type === 'fixed') {
      const perUse = code.discount_scope === 'per_pax' ? code.value : code.value
      // Note: This is an approximation. Actual saved amount depends on booking details.
      return code.used_count * perUse
    } else {
      // For percentage, we can't calculate without booking amounts
      return null
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="h-10 bg-gray-200 rounded w-1/3 mb-6"></div>
            <div className="bg-white rounded-lg shadow">
              <div className="h-12 bg-gray-200 rounded-t-lg"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-100 border-b border-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error && discountCodes.length === 0) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen-kortingscodes" />
      
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-yellow-400">Kortingscodes</h1>
            <p className="text-gray-600 mt-1">{discountCodes.length} kortingscodes</p>
          </div>
          
          <div className="flex items-center space-x-4">
            {/* Search */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              />
            </div>

            {/* New Code Button */}
            <button
              onClick={handleNewCode}
              className="bg-yellow-400 text-white px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Nieuwe kortingscode toevoegen
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Discount Codes Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Code
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider max-w-[200px]">
                    Reizen
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Korting
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider whitespace-normal min-w-[140px]">
                    Gebruik
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Bespaard
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Geldigheid
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider sticky right-0 z-10 shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] bg-gray-50">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredCodes.map((code) => {
                  const status = getStatusBadge(code)
                  const totalSaved = calculateTotalSaved(code)
                  
                  return (
                    <tr
                      key={code.id}
                      className="group hover:bg-gray-50 cursor-pointer"
                      onClick={() => handleRowClick(code)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                        {code.code}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center max-w-[200px]">
                        {code.applies_to_all_trips ? (
                          <span className="text-gray-600 truncate">Alle reizen</span>
                        ) : code.trips && code.trips.length > 0 ? (
                          <span className="text-gray-600 truncate">{code.trips.length} {code.trips.length === 1 ? 'reis' : 'reizen'}</span>
                        ) : (
                          <span className="text-gray-400 truncate">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                        {formatDiscount(code)}
                      </td>
                      <td className="px-6 py-4 whitespace-normal text-base text-gray-900 text-center min-w-[140px]">
                        {code.used_count} keer gebruikt
                        {code.max_uses !== null && ` / ${code.max_uses} max`}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                        {totalSaved !== null ? (
                          new Intl.NumberFormat('nl-NL', {
                            style: 'currency',
                            currency: 'EUR',
                          }).format(totalSaved)
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        <span className={`inline-flex px-2 py-1 text-base font-semibold rounded-full ${status.color}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                        {code.starts_at || code.expires_at ? (
                          <span>
                            {formatDate(code.starts_at)} - {formatDate(code.expires_at)}
                          </span>
                        ) : (
                          <span className="text-gray-400">Onbeperkt</span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-center sticky right-0 z-10 shadow-[-4px_0px_6px_-2px_rgba(0,0,0,0.05)] bg-white group-hover:bg-gray-50">
                        <button className="text-yellow-400 hover:text-yellow-500">
                          <img 
                            src="/Arrow_icon.png" 
                            alt="Navigate" 
                            className="w-[40px] h-[40px] min-w-[40px] shrink-0 object-contain"
                          />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        {filteredCodes.length === 0 && (
          <div className="text-center py-12">
            {searchTerm.trim() ? (
              <p className="text-gray-500 text-base">Geen kortingscodes gevonden die beginnen met "{searchTerm}"</p>
            ) : discountCodes.length === 0 ? (
              <p className="text-gray-500 text-base">Geen kortingscodes gevonden</p>
            ) : null}
          </div>
        )}
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <DiscountCodeModal
          isOpen={showModal}
          onClose={handleModalClose}
          onSave={handleSave}
          onDelete={async (codeId: string) => {
            if (!user?.organisatie_id) return

            try {
              const result = await deleteDiscountCode(codeId, user.organisatie_id)

              if (!result.success) {
                toast.error(result.error || 'Fout bij verwijderen van kortingscode')
                return
              }

              toast.success('Kortingscode succesvol verwijderd')
              handleModalClose()
              await fetchData()
            } catch (error: any) {
              console.error('Error deleting discount code:', error)
              toast.error(error.message || 'Er is een fout opgetreden bij het verwijderen')
            }
          }}
          editingCode={editingCode}
          trips={trips}
          saving={saving}
          organisatieId={user?.organisatie_id}
        />
      )}
    </div>
  )
}

