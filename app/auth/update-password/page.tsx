"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import Logo from "@/components/ui/Logo"

function UpdatePasswordForm() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  const [isValidSession, setIsValidSession] = useState(false)
  const router = useRouter()
  const searchParams = useSearchParams()

  useEffect(() => {
    const checkSession = async () => {
      // Check if we have access token in URL (from magic link)
      const accessToken = searchParams.get('access_token')
      const refreshToken = searchParams.get('refresh_token')
      
      if (accessToken && refreshToken) {
        // Set session from URL params
        const { data, error } = await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        })
        
        if (!error && data.session) {
          setIsValidSession(true)
        } else {
          setError("Ongeldige of verlopen activatie link.")
        }
      } else {
        // Check if user already has an active session
        const { data: { session } } = await supabase.auth.getSession()
        if (session) {
          setIsValidSession(true)
        } else {
          setError("Geen geldige sessie gevonden. Gebruik de activatie link uit uw e-mail.")
        }
      }
    }

    checkSession()
  }, [searchParams])

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    // Validate passwords match
    if (password !== confirmPassword) {
      setError("Wachtwoorden komen niet overeen")
      setLoading(false)
      return
    }

    // Validate password length
    if (password.length < 8) {
      setError("Wachtwoord moet minimaal 8 karakters bevatten")
      setLoading(false)
      return
    }

    try {
      const { error } = await supabase.auth.updateUser({
        password: password
      })

      if (error) {
        setError(error.message)
      } else {
        setSuccess(true)
        // Redirect to dashboard after successful password update
        setTimeout(() => {
          router.push("/dashboard/pilgrim")
        }, 2000)
      }
    } catch (err) {
      setError("Er is een fout opgetreden. Probeer het opnieuw.")
    } finally {
      setLoading(false)
    }
  }

  if (!isValidSession && !error) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="w-full max-w-md text-center">
          <div className="text-center mb-12">
            <Logo size="2xl" showTagline={true} />
          </div>
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-12">
            <Logo size="2xl" showTagline={true} />
          </div>
          
          <div className="bg-green-50 border border-green-200 text-green-600 px-6 py-4 rounded-md text-center">
            <h2 className="font-semibold mb-2 text-lg">Account geactiveerd!</h2>
            <p className="text-sm">Je wachtwoord is succesvol ingesteld. Je wordt doorgestuurd naar je dashboard...</p>
          </div>
        </div>
      </div>
    )
  }

  if (error && !isValidSession) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-12">
            <Logo size="2xl" showTagline={true} />
          </div>
          
          <div className="bg-red-50 border border-red-200 text-red-600 px-6 py-4 rounded-md text-center">
            <h2 className="font-semibold mb-2">Ongeldige link</h2>
            <p className="text-sm mb-4">{error}</p>
            <p className="text-sm text-gray-500">
              Neem contact op met uw reisorganisatie voor een nieuwe activatie link.
            </p>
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

        {/* Update Password Form */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Activeer je account</h2>
          <p className="text-gray-600 text-sm">
            Stel je wachtwoord in om toegang te krijgen tot je persoonlijke reisportaal.
          </p>
        </div>

        <form onSubmit={handleUpdatePassword} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
              Nieuw wachtwoord
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimaal 8 karakters"
              required
              minLength={8}
              className="w-full px-4 py-3 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500"
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 mb-2">
              Bevestig wachtwoord
            </label>
            <input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Herhaal je wachtwoord"
              required
              minLength={8}
              className="w-full px-4 py-3 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 text-gray-800 font-bold py-3 px-4 rounded-md hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Wachtwoord opslaan..." : "Activeer Account"}
          </button>
        </form>

        {/* Help text */}
        <div className="text-center mt-8">
          <p className="text-sm text-gray-500">
            Na activatie krijg je toegang tot je reisschema en reisinformatie.
          </p>
        </div>
      </div>
    </div>
  )
}

export default function UpdatePasswordPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    }>
      <UpdatePasswordForm />
    </Suspense>
  )
}

