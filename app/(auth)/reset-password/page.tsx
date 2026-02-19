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
  const [userRole, setUserRole] = useState<string[] | null>(null)
  const [isValidSession, setIsValidSession] = useState(false)
  const router = useRouter()

  useEffect(() => {
    const handleSession = async () => {
      // 1. Check of Supabase de sessie al heeft gevonden
      const { data: { session } } = await supabase.auth.getSession()
      if (session) {
        setIsValidSession(true)
        return
      }

      // 2. Handmatige Hash Parsing (Fallback voor als auto-detect faalt)
      // Next.js ziet de hash niet in searchParams, dus we gebruiken window.location
      const hash = typeof window !== 'undefined' ? window.location.hash : ''
      if (hash && hash.includes('access_token')) {
        try {
          // Verwijder de '#' en parse de parameters
          const params = new URLSearchParams(hash.substring(1))
          const accessToken = params.get('access_token')
          const refreshToken = params.get('refresh_token')

          if (accessToken && refreshToken) {
            console.log("Hash tokens found, forcing session...")
            const { data, error } = await supabase.auth.setSession({
              access_token: accessToken,
              refresh_token: refreshToken,
            })

            if (!error && data.session) {
              setIsValidSession(true)
              return
            }
          }
        } catch (e) {
          console.error("Error parsing hash:", e)
        }
      }
    }

    handleSession()

    // 3. Blijf luisteren naar events (voor het geval Supabase het alsnog zelf oppikt)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log("Auth Event:", event)
      if (event === 'PASSWORD_RECOVERY' || session) {
        setIsValidSession(true)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const handleResetPassword = async (e: React.FormEvent) => {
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
    if (password.length < 6) {
      setError("Wachtwoord moet minimaal 6 karakters bevatten")
      setLoading(false)
      return
    }

    try {
      const { data: authData, error } = await supabase.auth.updateUser({
        password: password
      })

      if (error) {
        setError(error.message)
        setLoading(false)
        return
      }

      const userId = authData?.user?.id
      if (userId) {
        const { data: userRows } = await supabase
          .from("users")
          .select("role")
          .eq("auth_user_id", userId)

        const rolesSet = new Set<string>()
        if (userRows) {
          for (const row of userRows) {
            const role = row?.role
            if (role != null) {
              if (Array.isArray(role)) {
                role.forEach((r) => rolesSet.add(r))
              } else {
                rolesSet.add(role)
              }
            }
          }
        }
        const roleArray = rolesSet.size > 0 ? Array.from(rolesSet) : null
        setUserRole(roleArray)
        const isDashboardUser =
          roleArray?.some(
            (r) => r === "admin" || r === "organisator"
          ) ?? false
        if (isDashboardUser) {
          setTimeout(() => {
            router.push("/dashboard")
          }, 2000)
        }
      }

      setSuccess(true)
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
    const isAppOnlyUser =
      userRole?.some((r) => r === "guide" || r === "pilgrim") ?? false
    return (
      <div className="min-h-screen bg-white flex items-center justify-center px-4">
        <div className="w-full max-w-md">
          <div className="text-center mb-12">
            <Logo size="2xl" showTagline={true} />
          </div>

          <div className="bg-green-50 border border-green-200 text-green-600 px-6 py-4 rounded-md text-center">
            <h2 className="font-semibold mb-2">Wachtwoord succesvol gewijzigd!</h2>
            {isAppOnlyUser ? (
              <p className="text-sm">
                Je kunt dit venster nu sluiten. Open de Rihlaah app op je telefoon om in te loggen met je nieuwe wachtwoord.
              </p>
            ) : (
              <p className="text-sm">Je wordt doorgestuurd naar je dashboard...</p>
            )}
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
            <Link 
              href="/forgot-password" 
              className="text-yellow-600 hover:text-yellow-700 font-medium transition-colors"
            >
              Vraag een nieuwe reset link aan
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

        {/* Reset Password Form */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Nieuw wachtwoord instellen</h2>
          <p className="text-gray-600 text-sm">
            Voer je nieuwe wachtwoord in om je account te beveiligen.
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
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Nieuw wachtwoord (minimaal 6 karakters)"
              required
              className="w-full px-4 py-3 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500"
            />
          </div>

          <div>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Wachtwoord bevestigen"
              required
              className="w-full px-4 py-3 border border-yellow-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 text-gray-800 font-bold py-3 px-4 rounded-md hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Wachtwoord wijzigen..." : "Wachtwoord wijzigen"}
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

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    }>
      <ResetPasswordForm />
    </Suspense>
  )
}