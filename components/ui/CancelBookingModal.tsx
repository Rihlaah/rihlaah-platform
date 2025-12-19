'use client'

import { useState, useEffect } from 'react'
import StandardModal from './StandardModal'
import { supabase } from '@/lib/supabaseClient'
import { sendBookingCancellationEmail } from '@/lib/actions/booking'

interface CancelBookingModalProps {
  isOpen: boolean
  onClose: () => void
  bookingId: string
  bookingNumber: string
  onSuccess: () => void
}

export default function CancelBookingModal({
  isOpen,
  onClose,
  bookingId,
  bookingNumber,
  onSuccess
}: CancelBookingModalProps) {
  const [refundAction, setRefundAction] = useState<'full_refund' | 'partial_refund' | 'no_refund'>('full_refund')
  const [refundAmount, setRefundAmount] = useState<string>('')
  const [reason, setReason] = useState<string>('')
  const [totalPaid, setTotalPaid] = useState<number>(0)
  const [hasStripePayment, setHasStripePayment] = useState<boolean>(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fetchingData, setFetchingData] = useState(true)
  const [successData, setSuccessData] = useState<{
    total_refunded: number
    stripe_refunded: number
    cash_refunded: number
  } | null>(null)

  useEffect(() => {
    if (isOpen) {
      fetchPaymentData()
    } else {
      // Reset state when modal closes
      setRefundAction('full_refund')
      setRefundAmount('')
      setReason('')
      setError(null)
      setSuccessData(null)
    }
  }, [isOpen, bookingId])

  const fetchPaymentData = async () => {
    try {
      setFetchingData(true)
      setError(null)

      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      // Get booking details to calculate total paid
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured')
      }

      const cleanUrl = supabaseUrl.replace(/\/$/, '')
      const response = await fetch(`${cleanUrl}/functions/v1/organizer-booking-detail/${bookingId}`, {
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
      })

      if (!response.ok) {
        throw new Error('Failed to fetch booking details')
      }

      const data = await response.json()
      const booking = data.booking

      // Calculate total paid from payments
      const payments = booking.payments || []
      const paid = payments
        .filter((p: any) => p.stripe_status === 'paid' && p.payment_type !== 'refund')
        .reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0)

      setTotalPaid(paid)

      // Check if there's a Stripe payment
      const hasStripe = payments.some((p: any) => 
        p.stripe_payment_intent_id && p.stripe_payment_intent_id.startsWith('pi_')
      )
      setHasStripePayment(hasStripe)
    } catch (error: any) {
      console.error('Error fetching payment data:', error)
      setError(error.message || 'Fout bij ophalen betalingsgegevens')
    } finally {
      setFetchingData(false)
    }
  }

  const handleSubmit = async () => {
    try {
      setLoading(true)
      setError(null)

      // Validate partial refund amount
      if (refundAction === 'partial_refund') {
        const amount = parseFloat(refundAmount)
        if (isNaN(amount) || amount <= 0) {
          setError('Voer een geldig bedrag in voor gedeeltelijke terugbetaling')
          return
        }
        if (amount > totalPaid) {
          setError(`Het terugbetalingsbedrag mag niet hoger zijn dan het betaalde bedrag (€${totalPaid.toFixed(2)})`)
          return
        }
      }

      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      if (!supabaseUrl) {
        throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured')
      }

      const cleanUrl = supabaseUrl.replace(/\/$/, '')

      // Calculate refund amount based on action
      let calculatedRefundAmount = 0
      if (refundAction === 'full_refund') {
        calculatedRefundAmount = totalPaid
      } else if (refundAction === 'partial_refund') {
        calculatedRefundAmount = parseFloat(refundAmount)
      } else {
        // no_refund - just cancel without refund
        calculatedRefundAmount = 0
      }

      const requestBody: any = {
        booking_id: bookingId,
        refund_amount: calculatedRefundAmount,
        reason: reason || undefined
      }

      const response = await fetch(`${cleanUrl}/functions/v1/cancel-booking`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(requestBody),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || errorData.details || `HTTP ${response.status}: ${response.statusText}`)
      }

      // Read response data
      const responseData = await response.json()
      
      // Send cancellation email to customer
      if (responseData.success) {
        const refundDetails = {
          total: responseData.total_refunded || calculatedRefundAmount || 0,
          stripe: responseData.stripe_refunded || 0,
          cash: responseData.cash_refunded || 0,
        }

        const emailResult = await sendBookingCancellationEmail(bookingId, refundDetails)
        
        if (!emailResult.success) {
          console.warn('[CancelBookingModal] Failed to send cancellation email:', emailResult.error)
          // Don't fail the cancellation if email fails - log warning only
        } else {
          console.log('[CancelBookingModal] Cancellation email sent successfully')
        }
      }
      
      // Show success state with feedback
      if (calculatedRefundAmount > 0) {
        setSuccessData({
          total_refunded: responseData.total_refunded || calculatedRefundAmount,
          stripe_refunded: responseData.stripe_refunded || 0,
          cash_refunded: responseData.cash_refunded || 0,
        })
      } else {
        // No refund - just close after showing success
        onSuccess()
        onClose()
      }
    } catch (error: any) {
      console.error('Error cancelling booking:', error)
      setError(error.message || 'Er is een fout opgetreden bij het annuleren van de boeking')
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount)
  }

  return (
    <StandardModal
      isOpen={isOpen}
      title={successData ? "Annulering Voltooid" : "Boeking Annuleren"}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="md"
    >
      {fetchingData ? (
        <div className="text-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400 mx-auto"></div>
          <p className="mt-4 text-gray-600">Gegevens ophalen...</p>
        </div>
      ) : successData ? (
        <div className="space-y-6">
          {/* Success State */}
          <div className="text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h3 className="text-xl font-bold text-gray-900 mb-4">Boeking succesvol geannuleerd</h3>
          </div>

          {/* Refund Details */}
          <div className="space-y-4">
            {successData.stripe_refunded > 0 && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <p className="text-base text-green-800">
                  <strong>✓ {formatCurrency(successData.stripe_refunded)}</strong> is automatisch teruggestort via Stripe.
                </p>
              </div>
            )}

            {successData.cash_refunded > 0 && (
              <div className="bg-yellow-50 border-2 border-yellow-400 rounded-lg p-4">
                <div className="flex items-start gap-3">
                  <svg className="w-6 h-6 text-yellow-600 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <div>
                    <p className="text-base font-bold text-yellow-900 mb-1">Let op: Contante terugbetaling</p>
                    <p className="text-base text-yellow-800">
                      <strong>{formatCurrency(successData.cash_refunded)}</strong> is als contante terugbetaling geregistreerd. U dient dit bedrag zelf aan de klant terug te geven.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Close Button */}
          <div className="flex justify-end pt-4 border-t">
            <button
              onClick={() => {
                onSuccess()
                onClose()
              }}
              className="px-6 py-2 bg-yellow-400 text-black font-medium rounded-lg hover:bg-yellow-500 transition-colors"
            >
              Sluiten
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary */}
          <div className="bg-gray-50 rounded-lg p-4">
            <div className="text-sm text-gray-600 mb-1">Huidig betaald</div>
            <div className="text-2xl font-bold text-gray-900">
              {formatCurrency(totalPaid)}
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-sm text-red-800">{error}</p>
            </div>
          )}

          {/* Warning for cash payments */}
          {!hasStripePayment && refundAction !== 'no_refund' && (
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-sm text-yellow-800">
                <strong>Let op:</strong> Deze betaling is contant gedaan. Regel de terugbetaling handmatig met de klant.
              </p>
            </div>
          )}

          {/* Refund Options */}
          <div className="space-y-4">
            <div className="text-sm font-medium text-gray-700 mb-3">Terugbetalingsoptie</div>

            {/* Full Refund */}
            <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
              <input
                type="radio"
                name="refund_action"
                value="full_refund"
                checked={refundAction === 'full_refund'}
                onChange={(e) => setRefundAction(e.target.value as any)}
                className="mt-1 mr-3"
                disabled={loading}
              />
              <div className="flex-1">
                <div className="font-medium text-gray-900">
                  Volledige terugbetaling
                  {hasStripePayment && <span className="text-gray-500 ml-2">(Via Stripe)</span>}
                </div>
                <div className="text-sm text-gray-600 mt-1">
                  {formatCurrency(totalPaid)}
                </div>
              </div>
            </label>

            {/* Partial Refund */}
            <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
              <input
                type="radio"
                name="refund_action"
                value="partial_refund"
                checked={refundAction === 'partial_refund'}
                onChange={(e) => setRefundAction(e.target.value as any)}
                className="mt-1 mr-3"
                disabled={loading}
              />
              <div className="flex-1">
                <div className="font-medium text-gray-900 mb-2">Gedeeltelijke terugbetaling</div>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">€</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={totalPaid}
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-8 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    disabled={loading || refundAction !== 'partial_refund'}
                  />
                </div>
                <div className="text-xs text-gray-500 mt-1">
                  Maximaal: {formatCurrency(totalPaid)}
                </div>
              </div>
            </label>

            {/* No Refund */}
            <label className="flex items-start p-4 border-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
              <input
                type="radio"
                name="refund_action"
                value="no_refund"
                checked={refundAction === 'no_refund'}
                onChange={(e) => setRefundAction(e.target.value as any)}
                className="mt-1 mr-3"
                disabled={loading}
              />
              <div className="flex-1">
                <div className="font-medium text-gray-900">Geen terugbetaling</div>
                <div className="text-sm text-gray-600 mt-1">
                  Alleen boeking annuleren
                </div>
              </div>
            </label>
          </div>

          {/* Reason (Optional) */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Reden (optioneel)
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Bijv. Klant heeft geboekt bij andere organisatie"
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              disabled={loading}
            />
          </div>

          {/* Action Buttons */}
          <div className="flex justify-end space-x-4 pt-4">
            <button
              onClick={onClose}
              disabled={loading}
              className="px-6 py-2 border-2 border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              Annuleren
            </button>
            <button
              onClick={handleSubmit}
              disabled={loading || (refundAction === 'partial_refund' && (!refundAmount || parseFloat(refundAmount) <= 0))}
              className="px-6 py-2 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Bezig...' : 'Boeking Annuleren'}
            </button>
          </div>
        </div>
      )}
    </StandardModal>
  )
}

