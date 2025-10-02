"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { checkUserRole } from "@/lib/authUtils"
import type { User } from "@supabase/supabase-js"
import Logo from "@/components/ui/Logo"

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      console.log('Organisator Dashboard: Getting user...')
      
      try {
        const { data: { user }, error } = await supabase.auth.getUser()
        console.log('Organisator Dashboard: User data:', { user, error })
        
        setUser(user)
        setLoading(false)
        
        if (!user) {
          console.log('Organisator Dashboard: No user found, redirecting to login')
          router.push("/login")
          return
        }

        // Check if user has organisator role
        console.log('Organisator Dashboard: Checking if user is organisator...')
        const organisatorUser = await checkUserRole('organisator')
        
        if (!organisatorUser) {
          console.log('Organisator Dashboard: User is not organisator, redirecting to appropriate dashboard')
          // Redirect to appropriate dashboard based on role
          const { userService } = await import('@/lib/database')
          const dbUser = await userService.getById(user.id)
          if (dbUser) {
            switch (dbUser.role) {
              case 'admin':
                router.push("/dashboard/admin")
                break
              case 'guide':
                router.push("/dashboard/guide")
                break
              case 'pilgrim':
                router.push("/dashboard/pilgrim")
                break
              default:
                router.push("/login")
            }
          } else {
            router.push("/login")
          }
          return
        }

        console.log('Organisator Dashboard: User is organisator, access granted')
      } catch (err) {
        console.error('Organisator Dashboard: Error getting user:', err)
        setLoading(false)
        router.push("/login")
      }
    }

    getUser()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Organisator Dashboard: Auth state change:', { event, session })
      
      if (event === 'SIGNED_OUT' || !session) {
        console.log('Organisator Dashboard: User signed out, redirecting to login')
        router.push("/login")
      } else {
        console.log('Organisator Dashboard: User session updated:', session.user)
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [router])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

  // Get current date and Islamic date
  const getCurrentDate = () => {
    const now = new Date()
    const days = ['Zondag', 'Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag']
    const months = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december']
    
    const dayName = days[now.getDay()]
    const day = now.getDate()
    const month = months[now.getMonth()]
    
    return { dayName, day, month }
  }

  const { dayName, day, month } = getCurrentDate()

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
    <div className="min-h-screen bg-gray-50">
      {/* Header/Navigation */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            {/* Logo */}
            <div className="flex items-center">
              <Logo size="xl" showTagline={false} />
            </div>

            {/* Navigation Links */}
            <nav className="hidden md:flex space-x-8">
              <a href="#" className="text-gray-800 font-medium border-b-2 border-yellow-400 pb-1">Dashboard</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Reizen</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Boekingen</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Beheer</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Mijn organisatie</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Feedback</a>
            </nav>

            {/* User Profile */}
            <div className="flex items-center space-x-4">
              <button
                onClick={handleSignOut}
                className="bg-yellow-400 w-10 h-10 rounded-full flex items-center justify-center hover:bg-yellow-500 transition-colors"
              >
                <svg className="w-5 h-5 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Overview Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
          {/* Date and Weather Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="text-center">
              <h2 className="text-2xl font-bold text-gray-800 mb-1">{dayName}</h2>
              <p className="text-xl text-gray-600 mb-4">{day} {month}</p>
              <p className="text-sm text-gray-500 mb-4">24 Safar 1447 AH</p>
              
              <div className="space-y-2">
                <div className="flex items-center justify-center space-x-2">
                  <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                  </svg>
                  <span className="text-gray-800 font-medium">36°C Mekka</span>
                </div>
                <div className="flex items-center justify-center space-x-2">
                  <svg className="w-5 h-5 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" clipRule="evenodd" />
                  </svg>
                  <span className="text-gray-800 font-medium">41°C Medina</span>
                </div>
              </div>
            </div>
          </div>

          {/* Actions Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Acties</h3>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-md hover:bg-gray-100 transition-colors cursor-pointer">
                <span className="text-sm text-gray-700">Reisschema aanmaken reizen week 18</span>
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-md hover:bg-gray-100 transition-colors cursor-pointer">
                <span className="text-sm text-gray-700">Begeleider toekennen aan reis 'Umrah29'</span>
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-md hover:bg-gray-100 transition-colors cursor-pointer">
                <span className="text-sm text-gray-700">Reizigers importeren reis 'Umrah29'</span>
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
            <a href="#" className="block text-center text-sm text-yellow-600 hover:text-yellow-700 mt-4 font-medium">
              Alle acties
            </a>
          </div>

          {/* Recent Messages Card */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Recente berichten</h3>
            <div className="flex justify-center items-center">
              <div className="relative">
                <svg className="w-16 h-16 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                  <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                </svg>
                <div className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full w-6 h-6 flex items-center justify-center font-bold">
                  4
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Active Trips */}
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-800 mb-6">Actieve reizen</h2>
          <div className="space-y-4">
            {/* Active Trip 1 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Umrah augustus 2025 - 14 dagen</h3>
                  <p className="text-sm text-gray-600">10-08-2025 t/m 24-08-2025</p>
                </div>
                <div className="flex items-center space-x-8">
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Redouan</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">43</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Mekka</p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>

            {/* Active Trip 2 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Umrah augustus 2025 - 10 dagen</h3>
                  <p className="text-sm text-gray-600">14-08-2025 t/m 26-08-2025</p>
                </div>
                <div className="flex items-center space-x-8">
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Ismaël</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">39</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Medina</p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </div>
        </div>

        {/* Upcoming Trips */}
        <div>
          <h2 className="text-2xl font-bold text-gray-800 mb-6">Komende reizen</h2>
          <div className="space-y-4">
            {/* Upcoming Trip 1 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Umrah Herfstvakantie 2025 (zuid)</h3>
                  <p className="text-sm text-gray-600">09-10-2025 t/m 19-10-2025</p>
                </div>
                <div className="flex items-center space-x-8">
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Yahia</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">46</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Nog niet gestart</p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>

            {/* Upcoming Trip 2 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 hover:shadow-md transition-shadow cursor-pointer">
              <div className="flex items-center justify-between">
                <div className="flex-1">
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">Umrah Herfstvakantie 2025 (noord)</h3>
                  <p className="text-sm text-gray-600">16-10-2025 t/m 26-10-2025</p>
                </div>
                <div className="flex items-center space-x-8">
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Mounir</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3z" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">48</p>
                  </div>
                  <div className="text-center">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center mx-auto mb-1">
                      <svg className="w-4 h-4 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.05 4.05a7 7 0 119.9 9.9L10 18.9l-4.95-4.95a7 7 0 010-9.9zM10 11a2 2 0 100-4 2 2 0 000 4z" clipRule="evenodd" />
                      </svg>
                    </div>
                    <p className="text-xs text-gray-600">Nog niet gestart</p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
