'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import StandardModal from '@/components/ui/StandardModal'
import ConfirmationModal from '@/components/ui/ConfirmationModal'
import type { DiscountCodeWithTrips, Trip, DiscountCodeFormData } from '@/lib/types'
import { getBookingsByDiscountCode } from '@/lib/actions/organizer/discount-codes'
import type { BookingWithMainBooker } from '@/lib/actions/organizer/discount-codes'

interface DiscountCodeModalProps {
  isOpen: boolean
  onClose: () => void
  onSave: (data: DiscountCodeFormData) => Promise<void>
  onDelete?: (codeId: string) => Promise<void>
  editingCode: DiscountCodeWithTrips | null
  trips: Trip[]
  saving: boolean
  organisatieId?: string
}

export default function DiscountCodeModal({
  isOpen,
  onClose,
  onSave,
  onDelete,
  editingCode,
  trips,
  saving,
  organisatieId,
}: DiscountCodeModalProps) {
  const [formData, setFormData] = useState<DiscountCodeFormData>({
    code: '',
    value: 0,
    discount_type: 'fixed',
    discount_scope: 'total',
    applies_to_all_trips: true,
    is_active: true,
    min_booking_amount: null,
    max_uses: null,
    starts_at: null,
    expires_at: null,
    trip_ids: [],
  })

  const [errors, setErrors] = useState<Record<string, string>>({})
  const [showDeleteConfirmation, setShowDeleteConfirmation] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [activeTab, setActiveTab] = useState<'instellingen' | 'boekingen'>('instellingen')
  const [bookings, setBookings] = useState<BookingWithMainBooker[]>([])
  const [loadingBookings, setLoadingBookings] = useState(false)
  const [bookingsError, setBookingsError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    if (editingCode) {
      setFormData({
        code: editingCode.code,
        value: editingCode.value,
        discount_type: editingCode.discount_type,
        discount_scope: editingCode.discount_scope,
        applies_to_all_trips: editingCode.applies_to_all_trips,
        is_active: editingCode.is_active ?? true,
        min_booking_amount: editingCode.min_booking_amount,
        max_uses: editingCode.max_uses,
        starts_at: editingCode.starts_at || null,
        expires_at: editingCode.expires_at || null,
        trip_ids: editingCode.trips?.map(t => t.id) || [],
      })
    } else {
      // Reset form for new code
      setFormData({
        code: '',
        value: 0,
        discount_type: 'fixed',
        discount_scope: 'total',
        applies_to_all_trips: true,
        is_active: true,
        min_booking_amount: null,
        max_uses: null,
        starts_at: null,
        expires_at: null,
        trip_ids: [],
      })
    }
    setErrors({})
    // Reset tab to instellingen when modal opens/closes or editing code changes
    setActiveTab('instellingen')
    setBookings([])
    setBookingsError(null)
  }, [editingCode, isOpen])

  // Load bookings when switching to boekingen tab
  useEffect(() => {
    if (activeTab === 'boekingen' && editingCode?.id && organisatieId) {
      loadBookings()
    }
  }, [activeTab, editingCode?.id, organisatieId])

  const loadBookings = async () => {
    if (!editingCode?.id || !organisatieId) return

    try {
      setLoadingBookings(true)
      setBookingsError(null)
      const result = await getBookingsByDiscountCode(editingCode.id, organisatieId)
      
      if (!result.success) {
        throw new Error(result.error || 'Fout bij ophalen van boekingen')
      }
      
      setBookings(result.data || [])
    } catch (error: any) {
      console.error('Error loading bookings:', error)
      setBookingsError(error.message || 'Er is een fout opgetreden bij het ophalen van de boekingen')
    } finally {
      setLoadingBookings(false)
    }
  }

  const handleBookingClick = (bookingId: string) => {
    onClose()
    router.push(`/dashboard/organisator/boekingen/${bookingId}`)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    // Validation
    const newErrors: Record<string, string> = {}
    
    if (!formData.code.trim()) {
      newErrors.code = 'Code is verplicht'
    }
    
    if (formData.value <= 0) {
      newErrors.value = 'Waarde moet groter zijn dan 0'
    }
    
    if (formData.discount_type === 'percentage' && formData.value > 100) {
      newErrors.value = 'Percentage mag niet hoger zijn dan 100%'
    }
    
    if (!formData.applies_to_all_trips && (!formData.trip_ids || formData.trip_ids.length === 0)) {
      newErrors.trip_ids = 'Selecteer minimaal één reis'
    }
    
    if (formData.starts_at && formData.expires_at) {
      const start = new Date(formData.starts_at)
      const end = new Date(formData.expires_at)
      if (end < start) {
        newErrors.expires_at = 'Einddatum moet na startdatum liggen'
      }
    }
    
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors)
      return
    }
    
    setErrors({})
    await onSave(formData)
  }

  const handleCodeChange = (value: string) => {
    // Remove spaces and force uppercase
    const noSpacesValue = value.replace(/\s/g, '')
    setFormData({ ...formData, code: noSpacesValue.toUpperCase() })
  }

  const formatDateForInput = (dateString: string | null) => {
    if (!dateString) return ''
    return new Date(dateString).toISOString().split('T')[0]
  }

  return (
    <StandardModal
      isOpen={isOpen}
      title={editingCode ? 'Kortingscode bewerken' : 'Nieuwe kortingscode toevoegen'}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="custom"
      customWidth="max-w-3xl"
    >
      {/* Tabs - Only show when editing existing code */}
      {editingCode && (
        <div className="mt-6 border-b border-gray-200 mb-6">
          <nav className="flex w-full">
            <button
              type="button"
              onClick={() => setActiveTab('instellingen')}
              className={`flex-1 py-2 px-4 text-lg font-medium ${
                activeTab === 'instellingen'
                  ? 'border-b-2 border-[#b38944] text-gray-900'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Instellingen
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('boekingen')}
              className={`flex-1 py-2 px-4 text-lg font-medium ${
                activeTab === 'boekingen'
                  ? 'border-b-2 border-[#b38944] text-gray-900'
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              Boekingen ({editingCode.used_count})
            </button>
          </nav>
        </div>
      )}

      {/* Tab Content Container with fixed height */}
      <div className="min-h-[600px] flex flex-col">
        {activeTab === 'instellingen' ? (
          <form id="discount-code-form" onSubmit={handleSubmit} className="space-y-6 flex-1">
        {/* Code */}
        <div>
          <label className="block text-base font-medium text-gray-700 mb-2">
            Code <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            value={formData.code}
            onChange={(e) => handleCodeChange(e.target.value)}
            className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent ${
              errors.code ? 'border-red-500' : 'border-gray-300'
            }`}
            placeholder="BIJVOORBEELD2026"
            required
          />
          {errors.code && <p className="mt-1 text-sm text-red-600">{errors.code}</p>}
        </div>

        {/* Trip Selection */}
        <div>
          <label className="block text-base font-medium text-gray-700 mb-3">
            Koppeling Reizen <span className="text-red-500">*</span>
          </label>
          <div className="space-y-3">
            <label className="flex items-center">
              <input
                type="radio"
                name="applies_to_all_trips"
                checked={formData.applies_to_all_trips}
                onChange={() => setFormData({ ...formData, applies_to_all_trips: true, trip_ids: [] })}
                className="mr-2 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
              />
              <span className="text-base text-gray-700">Alle reizen</span>
            </label>
            <label className="flex items-center">
              <input
                type="radio"
                name="applies_to_all_trips"
                checked={!formData.applies_to_all_trips}
                onChange={() => setFormData({ ...formData, applies_to_all_trips: false })}
                className="mr-2 h-4 w-4 text-yellow-400 focus:ring-yellow-400"
              />
              <span className="text-base text-gray-700">Specifieke reizen</span>
            </label>
          </div>
          
          {!formData.applies_to_all_trips && (
            <div className="mt-4">
              <select
                multiple
                value={formData.trip_ids || []}
                onChange={(e) => {
                  const selected = Array.from(e.target.selectedOptions, option => option.value)
                  setFormData({ ...formData, trip_ids: selected })
                }}
                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent min-h-[120px] ${
                  errors.trip_ids ? 'border-red-500' : 'border-gray-300'
                }`}
                size={5}
              >
                {trips.map((trip) => (
                  <option key={trip.id} value={trip.id}>
                    {trip.reisnaam} ({new Date(trip.startdatum).toLocaleDateString('nl-NL')})
                  </option>
                ))}
              </select>
              {errors.trip_ids && <p className="mt-1 text-sm text-red-600">{errors.trip_ids}</p>}
              <p className="mt-1 text-sm text-gray-500">Houd Ctrl (Cmd op Mac) ingedrukt om meerdere reizen te selecteren</p>
            </div>
          )}
        </div>

        {/* Discount Details */}
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Type <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.discount_type}
              onChange={(e) => setFormData({ ...formData, discount_type: e.target.value as 'fixed' | 'percentage' })}
              className="w-full px-4 py-2 h-[42px] border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
            >
              <option value="fixed">Vast bedrag (€)</option>
              <option value="percentage">Percentage (%)</option>
            </select>
          </div>
          
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Scope <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.discount_scope}
              onChange={(e) => setFormData({ ...formData, discount_scope: e.target.value as 'total' | 'per_pax' })}
              className="w-full px-4 py-2 h-[42px] border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
            >
              <option value="total">Totaalbedrag boeking</option>
              <option value="per_pax">Per Persoon</option>
            </select>
          </div>
          
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Waarde <span className="text-red-500">*</span>
            </label>
            <input
              type="number"
              step={formData.discount_type === 'percentage' ? '0.01' : '0.01'}
              min="0"
              max={formData.discount_type === 'percentage' ? '100' : undefined}
              value={formData.value || ''}
              onChange={(e) => setFormData({ ...formData, value: parseFloat(e.target.value) || 0 })}
              className={`w-full px-4 py-2 h-[42px] border rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent ${
                errors.value ? 'border-red-500' : 'border-gray-300'
              }`}
              placeholder={formData.discount_type === 'percentage' ? '10' : '50'}
              required
            />
            {errors.value && <p className="mt-1 text-sm text-red-600">{errors.value}</p>}
            <p className="mt-1 text-sm text-gray-500">
              {formData.discount_type === 'percentage' ? 'Percentage (0-100)' : 'Bedrag in euro\'s'}
            </p>
          </div>
        </div>

        {/* Limits */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Min. besteding (€)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={formData.min_booking_amount || ''}
              onChange={(e) => setFormData({ 
                ...formData, 
                min_booking_amount: e.target.value ? parseFloat(e.target.value) : null 
              })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              placeholder="Geen minimum"
            />
          </div>
          
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Maximaal aantal keer te gebruiken
            </label>
            <input
              type="number"
              min="1"
              value={formData.max_uses || ''}
              onChange={(e) => setFormData({ 
                ...formData, 
                max_uses: e.target.value ? parseInt(e.target.value) : null 
              })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              placeholder="Onbeperkt"
            />
          </div>
        </div>

        {/* Validity Period */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Startdatum
            </label>
            <input
              type="date"
              value={formatDateForInput(formData.starts_at ?? null)}
              onChange={(e) => setFormData({ 
                ...formData, 
                starts_at: e.target.value || null 
              })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
            />
          </div>
          
          <div>
            <label className="block text-base font-medium text-gray-700 mb-2">
              Einddatum
            </label>
            <input
              type="date"
              value={formatDateForInput(formData.expires_at ?? null)}
              onChange={(e) => setFormData({ 
                ...formData, 
                expires_at: e.target.value || null 
              })}
              className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent ${
                errors.expires_at ? 'border-red-500' : 'border-gray-300'
              }`}
            />
            {errors.expires_at && <p className="mt-1 text-sm text-red-600">{errors.expires_at}</p>}
          </div>
        </div>

        {/* Active Status Toggle */}
        <div>
          <label className="flex items-center space-x-3">
            <input
              type="checkbox"
              checked={formData.is_active ?? true}
              onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
              className="h-4 w-4 text-yellow-400 focus:ring-yellow-400 border-gray-300 rounded"
            />
            <span className="text-base font-medium text-gray-700">
              Code activeren
            </span>
          </label>
          <p className="mt-1 text-base text-gray-500 ml-7">
            Als dit uit staat, kan de code niet gebruikt worden, ongeacht de datum. Gedeactiveerde codes kunnen dezelfde naam hebben als andere gedeactiveerde codes.
          </p>
        </div>

      </form>
        ) : (
          /* Boekingen Tab */
          <div className="space-y-4 flex-1 flex flex-col">
          {loadingBookings ? (
            <div className="py-8 text-center">
              <div className="animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-1/4 mx-auto mb-4"></div>
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-16 bg-gray-100 rounded"></div>
                  ))}
                </div>
              </div>
            </div>
          ) : bookingsError ? (
            <div className="py-8 text-center">
              <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                <p className="text-red-800">{bookingsError}</p>
              </div>
            </div>
          ) : bookings.length === 0 ? (
            <div className="py-12 text-center">
              <svg
                className="mx-auto h-12 w-12 text-gray-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <p className="mt-4 text-base text-gray-500">Deze code is nog niet gebruikt</p>
            </div>
          ) : (
            <div className="overflow-x-auto flex-1">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      Boekingsnummer
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      Totaalbedrag
                    </th>
                    <th className="pl-2 pr-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {bookings.map((booking) => (
                    <tr
                      key={booking.id}
                      className="hover:bg-gray-50 cursor-pointer transition-colors"
                      onClick={() => handleBookingClick(booking.id)}
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                        {booking.booking_number}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                        {new Intl.NumberFormat('nl-NL', {
                          style: 'currency',
                          currency: 'EUR',
                        }).format(booking.total_amount)}
                      </td>
                      <td className="pl-2 pr-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                        <img 
                          src="/Arrow_icon.png" 
                          alt="Navigeer" 
                          className="w-[40px] h-[40px] ml-auto"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        )}
      </div>

      {/* Action Buttons - Only visible on Instellingen tab */}
      {activeTab === 'instellingen' && (
        <div className="flex justify-between items-center pt-4 mt-4 border-t border-gray-200">
          {/* Delete Button (only when editing) */}
          <div>
            {editingCode && onDelete && (
              <button
                type="button"
                onClick={() => setShowDeleteConfirmation(true)}
                className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 transition-colors"
                disabled={saving || deleting}
              >
                Verwijderen
              </button>
            )}
          </div>

          {/* Save/Cancel Buttons */}
          <div className="flex space-x-4">
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors font-medium"
              disabled={saving || deleting}
            >
              Annuleren
            </button>
            <button
              type="submit"
              form="discount-code-form"
              disabled={saving || deleting}
              className="px-6 py-2 bg-yellow-400 text-white rounded-lg hover:bg-yellow-500 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Opslaan...' : editingCode ? 'Bijwerken' : 'Aanmaken'}
            </button>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {editingCode && onDelete && (
        <ConfirmationModal
          isOpen={showDeleteConfirmation}
          title="Weet je het zeker?"
          message="Je staat op het punt deze kortingscode definitief te verwijderen. Dit kan niet ongedaan worden gemaakt."
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          onConfirm={async () => {
            if (!editingCode?.id) return
            try {
              setDeleting(true)
              await onDelete(editingCode.id)
              setShowDeleteConfirmation(false)
            } catch (error) {
              // Error is already handled in parent component
            } finally {
              setDeleting(false)
            }
          }}
          onCancel={() => setShowDeleteConfirmation(false)}
          isLoading={deleting}
          destructive={true}
        />
      )}
    </StandardModal>
  )
}

