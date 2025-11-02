"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { supabase } from "@/lib/supabaseClient"
import { updateLastLogin } from "@/lib/authUtils"
import { userService } from "@/lib/database"
import Logo from "@/components/ui/Logo"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      console.log('Attempting login for:', email)
      
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      console.log('Login response:', { data, error })

      if (error) {
        console.error('Login error:', error)
        setError(error.message)
      } else if (data.user) {
        console.log('Login successful, user:', data.user)

        // Set organisatie_id in Supabase session for RLS (non-blocking)
        // Use Promise.race with timeout to prevent blocking login flow
        Promise.race([
          supabase.rpc('set_current_organisatie').then(({ error: rpcError }) => {
            if (rpcError) {
              console.error('Error setting current organisatie:', rpcError)
            } else {
              console.log('Current organisatie set successfully.')
            }
          }),
          new Promise((resolve) => setTimeout(resolve, 2000)) // 2 second timeout
        ]).catch((rpcException) => {
          console.error('RPC execution failed or timed out:', rpcException)
        })

        // Check if user is active in database
        try {
          const dbUser = await userService.getById(data.user.id)
          console.log('Database user status:', dbUser?.status)
          
          if (!dbUser) {
            console.error('User not found in database for auth_user_id:', data.user.id)
            setError("Gebruiker niet gevonden in het systeem. Neem contact op met de beheerder.")
            // Sign out the user since they shouldn't be authenticated
            await supabase.auth.signOut()
            return
          }
          
          if (dbUser.status !== 'actief') {
            console.error('User is not active:', dbUser.status)
            setError("Uw account is niet actief. Neem contact op met de beheerder.")
            // Sign out the user since they shouldn't be authenticated
            await supabase.auth.signOut()
            return
          }
          
          console.log('User is active, proceeding with login')
          
          // Update last_login timestamp
          await updateLastLogin()
          
          console.log('Redirecting to dashboard...')
          router.push("/dashboard")
          
        } catch (dbError) {
          console.error('Error checking user status:', dbError)
          console.error('Error details:', {
            message: dbError instanceof Error ? dbError.message : 'Unknown error',
            stack: dbError instanceof Error ? dbError.stack : undefined,
            error: dbError
          })
          setError("Er is een fout opgetreden bij het controleren van uw account status.")
          // Sign out the user since we can't verify their status
          await supabase.auth.signOut()
        }
      }
    } catch (err) {
      console.error('Login exception:', err)
      setError("Er is een fout opgetreden. Probeer het opnieuw.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 flex items-center justify-center px-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="text-center mb-12">
          <Logo size="2xl" showTagline={true} />
        </div>

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-6">
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-lg-custom">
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
              className="w-full px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500 bg-white"
            />
          </div>

          <div>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Wachtwoord"
              required
              className="w-full px-4 py-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent text-gray-800 placeholder-gray-500 bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-yellow-400 text-white font-bold py-3 px-4 rounded-md hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:ring-offset-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? "Inloggen..." : "Inloggen"}
          </button>

          <div className="text-center">
            <Link 
              href="/forgot-password" 
              className="text-lg-custom text-gray-500 hover:text-gray-700 transition-colors"
            >
              Wachtwoord vergeten?
            </Link>
          </div>
        </form>

        {/* Sign up link */}
        <div className="text-center mt-8">
          <p className="text-lg-custom text-gray-500">
            Nog geen account?{" "}
            <Link 
              href="/signup" 
              className="text-yellow-600 hover:text-yellow-700 font-medium transition-colors"
            >
              Registreren
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
