'use client'

import { useState } from 'react'

interface PaymentClientProps {
  paymentId: string
  buttonColor: string
}

export default function PaymentClient({ paymentId, buttonColor }: PaymentClientProps) {
  const [processing, setProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePayNow = async () => {
    setProcessing(true)
    setError(null)

    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
      
      if (!supabaseUrl) {
        throw new Error('Supabase URL niet geconfigureerd')
      }

      const response = await fetch(`${supabaseUrl}/functions/v1/payment-checkout`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          payment_id: paymentId,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }))
        throw new Error(errorData.error?.message || 'Fout bij het aanmaken van betaalsessie')
      }

      const { url } = await response.json()
      
      if (url) {
        // Redirect to Stripe Checkout
        window.location.href = url
      } else {
        throw new Error('Geen checkout URL ontvangen')
      }
    } catch (err: any) {
      console.error('Error initiating payment:', err)
      setError(err.message || 'Er is een fout opgetreden bij het starten van de betaling')
      setProcessing(false)
    }
  }

  return (
    <>
      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}

      <button
        onClick={handlePayNow}
        disabled={processing}
        className="w-full py-4 px-6 rounded-xl font-bold text-lg text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed hover:brightness-95"
        style={{ backgroundColor: buttonColor }}
      >
        {processing ? 'Bezig...' : 'Betalen'}
      </button>
    </>
  )
}

