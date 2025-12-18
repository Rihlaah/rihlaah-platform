"use client"

import { useState } from "react"
import Link from "next/link"
import Logo from "@/components/ui/Logo"

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      })

      const data = await response.json()

      if (!response.ok) {
        setError(data.error || 'Er is een fout opgetreden.')
      } else {
        setSuccess(true)
      }
    } catch (err) {
      setError("Er is een fout opgetreden. Probeer het opnieuw.")
    } finally {
      setLoading(false)
    }
  }

  if (success) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          {/* Logo and Branding */}
          <div className="text-center mb-12">
            <Logo size="2xl" showTagline={true} />
          </div>

          <div className="bg-green-50 border border-green-200 text-green-600 px-6 py-4 rounded-md text-center">
            <h2 className="font-semibold mb-2">E-mail verzonden!</h2>
            <p className="text-sm mb-4">
              We hebben een wachtwoord reset link gestuurd naar <strong>{email}</strong>
            </p>
            <p className="text-sm">
              Controleer je inbox en klik op de link om je wachtwoord te resetten.
            </p>
          </div>

          <div className="text-center mt-8">
            <Link 
              href="/login" 
              className="text-yellow-600 hover:text-yellow-700 font-medium transition-colors"
            >
              ← Terug naar inloggen
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="text-center mb-12">
          <Logo size="2xl" showTagline={true} />
        </div>

        {/* Forgot Password Form */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Wachtwoord vergeten?</h2>
          <p className="text-gray-600 text-sm">
            Geen probleem! Voer je e-mailadres in en we sturen je een link om je wachtwoord te resetten.
          </p>
        </div>

        <form onSubmit={handleResetPassword} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm">
              {error}
            </div>
          )}

          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="E-mailadres"
              required
              className="w-full px-4 py-3 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 text-gray-800 font-bold py-3 px-4 rounded-md hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Verzenden..." : "Reset link verzenden"}
          </button>
        </form>

        {/* Back to login link */}
        <div className="text-center mt-8">
          <Link 
            href="/login" 
            className="text-yellow-600 hover:text-yellow-700 font-medium transition-colors"
          >
            ← Terug naar inloggen
          </Link>
        </div>
      </div>
    </div>
  )
}
