"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import type { User } from "@supabase/supabase-js"
import Logo from "@/components/ui/Logo"

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setLoading(false)
      
      if (!user) {
        router.push("/login")
        return
      }

      // TODO: Get user role from database and route accordingly
      // For now, we'll route to admin dashboard as default
      // In the future, this will be:
      // - Admin → /dashboard/admin
      // - Organisator → /dashboard/organisator
      // - Guide → /dashboard/guide
      // - Pelgrim → /dashboard/pelgrim
      
      router.push("/dashboard/admin")
    }

    getUser()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push("/login")
      } else {
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">Doorsturen naar dashboard...</p>
      </div>
    </div>
  )
}