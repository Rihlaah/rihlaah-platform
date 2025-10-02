"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieService, userService } from "@/lib/database"
import { checkUserRole } from "@/lib/authUtils"
import type { User } from "@supabase/supabase-js"
import Logo from "@/components/ui/Logo"
import AdminHeader from "@/components/ui/AdminHeader"

export default function AdminDashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeOrganisatiesCount, setActiveOrganisatiesCount] = useState(0)
  const [activeOrganisatorenCount, setActiveOrganisatorenCount] = useState(0)
  const [activePelgrimsCount, setActivePelgrimsCount] = useState(0)
  const [activeReizenCount, setActiveReizenCount] = useState(0)
  const [metricsLoading, setMetricsLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      console.log('Admin Dashboard: Getting user...')
      
      try {
        const { data: { user }, error } = await supabase.auth.getUser()
        console.log('Admin Dashboard: User data:', { user, error })
        
        setUser(user)
        setLoading(false)
        
        if (!user) {
          console.log('Admin Dashboard: No user found, redirecting to login')
          router.push("/login")
          return
        }

        // Check if user has admin role
        console.log('Admin Dashboard: Checking if user is admin...')
        const adminUser = await checkUserRole('admin')
        
        if (!adminUser) {
          console.log('Admin Dashboard: User is not admin, redirecting to appropriate dashboard')
          // Redirect to appropriate dashboard based on role
          const dbUser = await userService.getById(user.id)
          if (dbUser) {
            switch (dbUser.role) {
              case 'organisator':
                router.push("/dashboard/organisator")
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

        console.log('Admin Dashboard: User is admin, access granted')
      } catch (err) {
        console.error('Admin Dashboard: Error getting user:', err)
        setLoading(false)
        router.push("/login")
      }
    }

    getUser()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      console.log('Admin Dashboard: Auth state change:', { event, session })
      
      if (event === 'SIGNED_OUT' || !session) {
        console.log('Admin Dashboard: User signed out, redirecting to login')
        router.push("/login")
      } else {
        console.log('Admin Dashboard: User session updated:', session.user)
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [router])

  // Load metrics
  useEffect(() => {
    const loadMetrics = async () => {
      if (!user) {
        console.log('Admin Dashboard: No user, skipping metrics load')
        return
      }
      
      console.log('Admin Dashboard: Loading metrics for user:', user.id)
      
      try {
        setMetricsLoading(true)
        
        console.log('Admin Dashboard: Fetching organisaties count...')
        const organisatiesCount = await organisatieService.getActiveCount()
        console.log('Admin Dashboard: Organisaties count:', organisatiesCount)
        
        console.log('Admin Dashboard: Fetching organisatoren count...')
        const organisatorenCount = await userService.getActiveCountByRole('organisator')
        console.log('Admin Dashboard: Organisatoren count:', organisatorenCount)
        
        console.log('Admin Dashboard: Fetching pelgrims count...')
        const pelgrimsCount = await userService.getActiveCountByRole('pilgrim')
        console.log('Admin Dashboard: Pelgrims count:', pelgrimsCount)
        
        setActiveOrganisatiesCount(organisatiesCount)
        setActiveOrganisatorenCount(organisatorenCount)
        setActivePelgrimsCount(pelgrimsCount)
        // activeReizenCount remains 0 for now (no functionality yet)
        
        console.log('Admin Dashboard: All metrics loaded successfully')
      } catch (error) {
        console.error('Admin Dashboard: Error loading metrics:', error)
      } finally {
        setMetricsLoading(false)
      }
    }

    loadMetrics()
  }, [user])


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
      <AdminHeader currentPage="dashboard" />

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {/* Active Travel Organizations */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve reisorganisaties</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeOrganisatiesCount}</p>
            )}
          </div>

          {/* Active Organisatoren */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve organisatoren</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeOrganisatorenCount}</p>
            )}
          </div>

          {/* Active Pilgrims */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve pelgrims</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activePelgrimsCount}</p>
            )}
          </div>

          {/* Active Trips */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve reizen</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeReizenCount}</p>
            )}
          </div>
        </div>

        {/* Notifications Section */}
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 mb-8">
          <h3 className="text-lg font-bold text-gray-800 mb-4">Meldingen</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-yellow-600 font-medium">Van</th>
                  <th className="text-left py-3 px-4 text-yellow-600 font-medium">Onderwerp</th>
                  <th className="text-left py-3 px-4 text-yellow-600 font-medium">Ontvangen</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-3 px-4 text-gray-800">Redouan El Youssoufi</td>
                  <td className="py-3 px-4 text-gray-600">Nieuwe reis aanvraag</td>
                  <td className="py-3 px-4 text-gray-600">2 uur geleden</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-3 px-4 text-gray-800">Ismaël Hassan</td>
                  <td className="py-3 px-4 text-gray-600">Gids beschikbaarheid update</td>
                  <td className="py-3 px-4 text-gray-600">4 uur geleden</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-3 px-4 text-gray-800">Yahia Al-Rashid</td>
                  <td className="py-3 px-4 text-gray-600">Pelgrim registratie probleem</td>
                  <td className="py-3 px-4 text-gray-600">6 uur geleden</td>
                </tr>
                <tr className="border-b border-gray-100">
                  <td className="py-3 px-4 text-gray-800">Mounir Benali</td>
                  <td className="py-3 px-4 text-gray-600">Systeem feedback</td>
                  <td className="py-3 px-4 text-gray-600">1 dag geleden</td>
                </tr>
                <tr>
                  <td className="py-3 px-4 text-gray-800">Systeem</td>
                  <td className="py-3 px-4 text-gray-600">Wekelijkse rapportage</td>
                  <td className="py-3 px-4 text-gray-600">2 dagen geleden</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Activity Overview Section */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-800">Activiteitenoverzicht</h2>
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-600">Tijdsfilter:</span>
              <select className="border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400">
                <option value="7">7 dagen</option>
                <option value="30">30 dagen</option>
                <option value="90">90 dagen</option>
              </select>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Travel Organizations Chart */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Reisorganisaties</h3>
              <div className="h-64 flex items-end justify-between space-x-2">
                {/* Mock bar chart */}
                {[65, 45, 80, 55, 70, 40, 85].map((height, index) => (
                  <div key={index} className="flex flex-col items-center space-y-1">
                    <div className="w-8 bg-gray-200 rounded-t" style={{ height: `${height}%` }}>
                      <div className="w-full bg-yellow-400 rounded-t" style={{ height: '60%' }}></div>
                    </div>
                    <span className="text-xs text-gray-500">D{index + 1}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pilgrims Chart */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Pelgrims</h3>
              <div className="h-64 flex items-end justify-between space-x-2">
                {/* Mock bar chart */}
                {[70, 50, 85, 60, 75, 45, 90].map((height, index) => (
                  <div key={index} className="flex flex-col items-center space-y-1">
                    <div className="w-8 bg-gray-200 rounded-t" style={{ height: `${height}%` }}>
                      <div className="w-full bg-yellow-400 rounded-t" style={{ height: '55%' }}></div>
                    </div>
                    <span className="text-xs text-gray-500">D{index + 1}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Travel Activities Line Chart 1 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Reisactiviteiten</h3>
              <div className="h-64 relative">
                {/* Mock line chart */}
                <svg className="w-full h-full" viewBox="0 0 400 200">
                  {/* Grid lines */}
                  <defs>
                    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f3f4f6" strokeWidth="1"/>
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid)" />
                  
                  {/* Line 1 (Gray) */}
                  <polyline
                    fill="none"
                    stroke="#9ca3af"
                    strokeWidth="3"
                    points="20,180 60,160 100,140 140,120 180,100 220,80 260,60 300,40 340,20 380,10"
                  />
                  
                  {/* Line 2 (Yellow) */}
                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="3"
                    points="20,20 60,40 100,60 140,80 180,100 220,120 260,140 300,160 340,170 380,180"
                  />
                </svg>
              </div>
            </div>

            {/* Travel Activities Line Chart 2 */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Reisactiviteiten</h3>
              <div className="h-64 relative">
                {/* Mock line chart */}
                <svg className="w-full h-full" viewBox="0 0 400 200">
                  {/* Grid lines */}
                  <defs>
                    <pattern id="grid2" width="40" height="40" patternUnits="userSpaceOnUse">
                      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f3f4f6" strokeWidth="1"/>
                    </pattern>
                  </defs>
                  <rect width="100%" height="100%" fill="url(#grid2)" />
                  
                  {/* Line 1 (Gray) */}
                  <polyline
                    fill="none"
                    stroke="#9ca3af"
                    strokeWidth="3"
                    points="20,170 60,150 100,130 140,110 180,90 220,70 260,50 300,30 340,20 380,15"
                  />
                  
                  {/* Line 2 (Yellow) */}
                  <polyline
                    fill="none"
                    stroke="#fbbf24"
                    strokeWidth="3"
                    points="20,30 60,50 100,70 140,90 180,110 220,130 260,150 300,160 340,170 380,175"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
