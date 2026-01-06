"use client"

import { useState, useEffect, Suspense } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { supabase } from "@/lib/supabaseClient"
import Logo from "@/components/ui/Logo"

function ResetPasswordForm() {
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState(false)
  
  // Status: validating (bezig met hash checken), valid (ingelogd), invalid (mislukt/timeout)
  const [sessionStatus, setSessionStatus] = useState<'validating' | 'valid' | 'invalid'>('validating')
  
  const router = useRouter()

  useEffect(() => {
    let mounted = true;

    const handleSession = async () => {
      // 1. Check of we al ingelogd zijn (via cookie)
      const { data: { session: existingSession } } = await supabase.auth.getSession()
      if (existingSession && mounted) {
        console.log("Reeds ingelogd via cookie")
        setSessionStatus('valid')
        return
      }

      // 2. HANDMATIGE HASH PARSING (De Nuclear Option)
      // We wachten niet op Supabase event listener, we pakken het zelf.
      const hash = window.location.hash
      console.log("Checking Hash:", hash) // Debug log voor jou

      if (hash && hash.includes('access_token')) {
        // Haal tokens uit de hash string (verwijder het hekje #)
        const params = new URLSearchParams(hash.substring(1)) 
        const accessToken = params.get('access_token')
        const refreshToken = params.get('refresh_token')

        if (accessToken) {
          console.log("Token gevonden in URL, sessie forceren...")
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken || '',
          })

          if (!error && data.session && mounted) {
            console.log("Sessie succesvol hersteld!")
            setSessionStatus('valid')
            return
          } else {
            console.error("Fout bij zetten sessie:", error)
          }
        }
      }

      // 3. Fallback: Luister alsnog naar events (voor het geval de hash al weg is maar Supabase hem heeft)
      const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (!mounted) return
        if (event === 'PASSWORD_RECOVERY' || (event === 'SIGNED_IN' && session)) {
          setSessionStatus('valid')
        }
      })

      // Timeout: Als we na 4 seconden nog niks hebben, geef op.
      setTimeout(() => {
        if (mounted) {
            setSessionStatus(prev => prev === 'validating' ? 'invalid' : prev)
        }
      }, 4000)

      return () => {
        subscription.unsubscribe()
      }
    }

    handleSession()

    return () => { mounted = false }
  }, [])

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    if (password !== confirmPassword) {
      setError("Wachtwoorden komen niet overeen")
      setLoading(false)
      return
    }

    if (password.length < 6) {
      setError("Wachtwoord moet minimaal 6 karakters bevatten")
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
        setTimeout(() => {
          router.push("/dashboard")
        }, 2000)
      }
    } catch (err) {
      setError("Er is een fout opgetreden.")
    } finally {
      setLoading(false)
    }
  }

  // --- UI STATES ---

  if (sessionStatus === 'validating') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center">
            <Logo size="2xl" showTagline={true} />
          </div>
          <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
            <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
              <div className="text-center">
                <div className="animate-pulse flex flex-col items-center">
                  <div className="h-4 w-48 bg-gray-200 rounded mb-4"></div>
                  <p className="text-gray-500 text-sm">Link controleren...</p>
                  <p className="text-xs text-gray-300 mt-2">Checking credentials...</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (sessionStatus === 'invalid' && !success) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center">
            <Logo size="2xl" showTagline={true} />
          </div>
          <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
            <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
              <div className="bg-red-50 border border-red-200 text-red-600 px-6 py-4 rounded-md text-center">
                <h2 className="font-semibold mb-2">Ongeldige link</h2>
                <p className="text-sm mb-4">We konden geen geldige sessie herstellen.</p>
                <Link href="/login" className="text-yellow-600 hover:text-yellow-700 font-medium underline">
                  Terug naar inloggen
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center">
            <Logo size="2xl" showTagline={true} />
          </div>
          <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
            <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
              <div className="bg-green-50 border border-green-200 text-green-600 px-6 py-4 rounded-md text-center">
                <h2 className="font-semibold mb-2">Wachtwoord succesvol gewijzigd!</h2>
                <p className="text-sm">Je wordt doorgestuurd naar je dashboard...</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }
  
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Logo size="2xl" showTagline={true} />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold" style={{ color: '#393e45' }}>
          Nieuw wachtwoord instellen
        </h2>
        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10">
            <form onSubmit={handleResetPassword} className="space-y-6">
              {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm">
                  {error}
                </div>
              )}
              <div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nieuw wachtwoord (min 6 tekens)"
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500 bg-white"
                />
              </div>
              <div>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Bevestig wachtwoord"
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500 bg-white"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-yellow-400 text-white font-bold py-3 px-4 rounded-md hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? "Bezig..." : "Wachtwoord wijzigen"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<div>Laden...</div>}>
      <ResetPasswordForm />
    </Suspense>
  )
}