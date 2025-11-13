"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { updateLastLogin } from "@/lib/authUtils"
import { userService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import type { UserWithOrganisatie } from "@/lib/types"
import Logo from "@/components/ui/Logo"

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      console.log('Dashboard: Getting user...')
      
      try {
        const { data: { user }, error } = await supabase.auth.getUser()
        console.log('Dashboard: User data:', { user, error })
        
        setUser(user)
        setLoading(false)
        
        if (!user) {
          console.log('Dashboard: No user found, redirecting to login')
          router.push("/login")
          return
        }

        console.log('Dashboard: User found, getting user role from database...')
        
        // Update last_login timestamp (in case user accessed dashboard directly)
        await updateLastLogin()
        
        // Get user role from database
        try {
          const dbUser = await userService.getById(user.id)
          console.log('Dashboard: Database user data:', dbUser)
          
          if (!dbUser) {
            console.error('Dashboard: User not found in database, redirecting to login')
            router.push("/login")
            return
          }
          
          // Check if user is active
          if (dbUser.status !== 'actief') {
            console.error('Dashboard: User is not active:', dbUser.status, 'redirecting to login')
            // Sign out the user since they shouldn't be authenticated
            await supabase.auth.signOut()
            router.push("/login")
            return
          }
          
          // Route based on user role (use primary role for routing)
          console.log('Dashboard: Routing user with role:', dbUser.role)
          
          const { getPrimaryRole } = await import('@/lib/roleUtils')
          const primaryRole = getPrimaryRole(dbUser.role)
          
          switch (primaryRole) {
            case 'admin':
              console.log('Dashboard: Redirecting admin to admin dashboard')
              router.push("/dashboard/admin")
              break
            case 'organisator':
              console.log('Dashboard: Redirecting organisator to organisator dashboard')
              router.push("/dashboard/organisator")
              break
            case 'guide':
              console.log('Dashboard: Redirecting guide to guide dashboard')
              router.push("/dashboard/guide")
              break
            case 'pilgrim':
              console.log('Dashboard: Redirecting pilgrim to pilgrim dashboard')
              router.push("/dashboard/pilgrim")
              break
            default:
              console.error('Dashboard: Unknown user role:', dbUser.role)
              router.push("/login")
          }
        } catch (dbError) {
          console.error('Dashboard: Error getting user from database:', dbError)
          router.push("/login")
        }
      } catch (err) {
        console.error('Dashboard: Error getting user:', err)
        setLoading(false)
        router.push("/login")
      }
    }

    getUser()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Dashboard: Auth state change:', { event, session })
      
      if (event === 'SIGNED_OUT' || !session) {
        console.log('Dashboard: User signed out, redirecting to login')
        router.push("/login")
      } else {
        console.log('Dashboard: User session updated:', session.user)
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