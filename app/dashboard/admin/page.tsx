"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieService, userService, tripService } from "@/lib/database"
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
  const [activeBegeleidersCount, setActiveBegeleidersCount] = useState(0)
  const [metricsLoading, setMetricsLoading] = useState(true)
  const [weeklyData, setWeeklyData] = useState<Array<{week: string, count: number, weekStart: string, weekEnd: string}>>([])
  const [weeklyDataLoading, setWeeklyDataLoading] = useState(true)
  const [weeklyPilgrimData, setWeeklyPilgrimData] = useState<Array<{week: string, count: number, weekStart: string, weekEnd: string}>>([])
  const [weeklyPilgrimDataLoading, setWeeklyPilgrimDataLoading] = useState(true)
  const [timeFilter, setTimeFilter] = useState<'day' | 'week' | 'month' | 'year'>('week')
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
            const { getPrimaryRole } = await import('@/lib/roleUtils')
            const primaryRole = getPrimaryRole(dbUser.role)
            
            switch (primaryRole) {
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
        
        // Fetch all metrics from API route (uses admin client, bypasses RLS)
        console.log('Admin Dashboard: Fetching metrics from API...')
        
        // Get access token from Supabase session
        const { data: { session } } = await supabase.auth.getSession()
        if (!session?.access_token) {
          throw new Error('No session found')
        }
        
        const response = await fetch('/api/admin/metrics', {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        })
        
        if (!response.ok) {
          throw new Error(`Failed to fetch metrics: ${response.statusText}`)
        }
        
        const metrics = await response.json()
        console.log('Admin Dashboard: Metrics received:', metrics)
        
        setActiveOrganisatiesCount(metrics.activeOrganisaties || 0)
        setActiveOrganisatorenCount(metrics.activeOrganisatoren || 0)
        setActivePelgrimsCount(metrics.activePelgrims || 0)
        setActiveReizenCount(metrics.activeReizen || 0)
        setActiveBegeleidersCount(metrics.activeBegeleiders || 0)
        
        console.log('Admin Dashboard: All metrics loaded successfully')
      } catch (error) {
        console.error('Admin Dashboard: Error loading metrics:', error)
      } finally {
        setMetricsLoading(false)
      }
    }

    loadMetrics()
  }, [user])

  // Load activity data based on time filter
  useEffect(() => {
    const loadActivityData = async () => {
      if (!user) {
        console.log('Admin Dashboard: No user, skipping activity data load')
        return
      }
      
      console.log('Admin Dashboard: Loading activity data for user:', user.id, 'filter:', timeFilter)
      
      try {
        setWeeklyDataLoading(true)
        
        console.log('Admin Dashboard: Fetching organization activity data...')
        const data = await organisatieService.getActivityData(7, timeFilter)
        console.log('Admin Dashboard: Activity data:', data)
        
        setWeeklyData(data)
        
        console.log('Admin Dashboard: Activity data loaded successfully')
      } catch (error) {
        console.error('Admin Dashboard: Error loading activity data:', error)
      } finally {
        setWeeklyDataLoading(false)
      }
    }

    loadActivityData()
  }, [user, timeFilter])

  // Load pilgrim activity data based on time filter
  useEffect(() => {
    const loadPilgrimActivityData = async () => {
      if (!user) {
        console.log('Admin Dashboard: No user, skipping pilgrim activity data load')
        return
      }
      
      console.log('Admin Dashboard: Loading pilgrim activity data for user:', user.id, 'filter:', timeFilter)
      
      try {
        setWeeklyPilgrimDataLoading(true)
        
        console.log('Admin Dashboard: Fetching pilgrim activity data...')
        const data = await userService.getPilgrimActivityData(7, timeFilter)
        console.log('Admin Dashboard: Pilgrim activity data:', data)
        
        setWeeklyPilgrimData(data)
        
        console.log('Admin Dashboard: Pilgrim activity data loaded successfully')
      } catch (error) {
        console.error('Admin Dashboard: Error loading pilgrim activity data:', error)
      } finally {
        setWeeklyPilgrimDataLoading(false)
      }
    }

    loadPilgrimActivityData()
  }, [user, timeFilter])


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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
          {/* Active Travel Organizations */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Reisorganisaties</h3>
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
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Organisatoren</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeOrganisatorenCount}</p>
            )}
          </div>

          {/* Active Begeleiders */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Begeleiders</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeBegeleidersCount}</p>
            )}
          </div>

          {/* Active Trips */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Reizen</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activeReizenCount}</p>
            )}
          </div>

          {/* Active Pilgrims */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Pelgrims</h3>
            {metricsLoading ? (
              <div className="animate-pulse">
                <div className="h-12 w-16 bg-gray-200 rounded mx-auto"></div>
              </div>
            ) : (
              <p className="text-4xl font-bold text-yellow-400">{activePelgrimsCount}</p>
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
              <select 
                value={timeFilter} 
                onChange={(e) => setTimeFilter(e.target.value as 'day' | 'week' | 'month' | 'year')}
                className="border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-400"
              >
                <option value="day">Dag</option>
                <option value="week">Week</option>
                <option value="month">Maand</option>
                <option value="year">Jaar</option>
              </select>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Travel Organizations Chart */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Reisorganisaties</h3>
              <div className="h-64 relative">
                {weeklyDataLoading ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="animate-pulse text-gray-500">Laden...</div>
                  </div>
                ) : weeklyData.length === 0 ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="text-gray-500">Geen data beschikbaar</div>
                  </div>
                ) : (
                  <svg className="w-full h-full" viewBox="0 0 400 200">
                    {/* Grid lines */}
                    <defs>
                      <pattern id="grid-orgs" width="40" height="40" patternUnits="userSpaceOnUse">
                        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f3f4f6" strokeWidth="1"/>
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#grid-orgs)" />
                    
                    {/* Data points and line */}
                    {(() => {
                      const maxCount = Math.max(...weeklyData.map(w => w.count), 1)
                      const points = weeklyData.map((week, index) => {
                        const x = 20 + (index * (360 / (weeklyData.length - 1)))
                        const y = 180 - ((week.count / maxCount) * 160)
                        return `${x},${y}`
                      }).join(' ')
                      
                      return (
                        <>
                          {/* Line */}
                          <polyline
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="3"
                            points={points}
                          />
                          {/* Data points */}
                          {weeklyData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyData.length - 1)))
                            const y = 180 - ((week.count / maxCount) * 160)
                            return (
                              <circle
                                key={index}
                                cx={x}
                                cy={y}
                                r="4"
                                fill="#fbbf24"
                                stroke="white"
                                strokeWidth="2"
                              />
                            )
                          })}
                          {/* Week labels */}
                          {weeklyData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyData.length - 1)))
                            return (
                              <text
                                key={index}
                                x={x}
                                y="195"
                                textAnchor="middle"
                                className="text-xs fill-gray-500"
                              >
                                {week.week}
                              </text>
                            )
                          })}
                          {/* Value labels */}
                          {weeklyData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyData.length - 1)))
                            const y = 180 - ((week.count / maxCount) * 160)
                            return (
                              <text
                                key={index}
                                x={x}
                                y={y - 10}
                                textAnchor="middle"
                                className="text-xs fill-gray-700 font-bold"
                              >
                                {week.count}
                              </text>
                            )
                          })}
                        </>
                      )
                    })()}
                  </svg>
                )}
              </div>
              {weeklyData.length > 0 && (
                <div className="mt-4 text-center">
                  <p className="text-sm text-gray-600">
                    Totaal actieve organisaties: <span className="font-semibold text-yellow-600">{weeklyData[weeklyData.length - 1]?.count || 0}</span>
                  </p>
                </div>
              )}
            </div>

            {/* Pilgrims Chart */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Pelgrims</h3>
              <div className="h-64 relative">
                {weeklyPilgrimDataLoading ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="animate-pulse text-gray-500">Laden...</div>
                  </div>
                ) : weeklyPilgrimData.length === 0 ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <div className="text-gray-500">Geen data beschikbaar</div>
                  </div>
                ) : (
                  <svg className="w-full h-full" viewBox="0 0 400 200">
                    {/* Grid lines */}
                    <defs>
                      <pattern id="grid-pilgrims" width="40" height="40" patternUnits="userSpaceOnUse">
                        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#f3f4f6" strokeWidth="1"/>
                      </pattern>
                    </defs>
                    <rect width="100%" height="100%" fill="url(#grid-pilgrims)" />
                    
                    {/* Data points and line */}
                    {(() => {
                      const maxCount = Math.max(...weeklyPilgrimData.map(w => w.count), 1)
                      const points = weeklyPilgrimData.map((week, index) => {
                        const x = 20 + (index * (360 / (weeklyPilgrimData.length - 1)))
                        const y = 180 - ((week.count / maxCount) * 160)
                        return `${x},${y}`
                      }).join(' ')
                      
                      return (
                        <>
                          {/* Line */}
                          <polyline
                            fill="none"
                            stroke="#fbbf24"
                            strokeWidth="3"
                            points={points}
                          />
                          {/* Data points */}
                          {weeklyPilgrimData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyPilgrimData.length - 1)))
                            const y = 180 - ((week.count / maxCount) * 160)
                            return (
                              <circle
                                key={index}
                                cx={x}
                                cy={y}
                                r="4"
                                fill="#fbbf24"
                                stroke="white"
                                strokeWidth="2"
                              />
                            )
                          })}
                          {/* Week labels */}
                          {weeklyPilgrimData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyPilgrimData.length - 1)))
                            return (
                              <text
                                key={index}
                                x={x}
                                y="195"
                                textAnchor="middle"
                                className="text-xs fill-gray-500"
                              >
                                {week.week}
                              </text>
                            )
                          })}
                          {/* Value labels */}
                          {weeklyPilgrimData.map((week, index) => {
                            const x = 20 + (index * (360 / (weeklyPilgrimData.length - 1)))
                            const y = 180 - ((week.count / maxCount) * 160)
                            return (
                              <text
                                key={index}
                                x={x}
                                y={y - 10}
                                textAnchor="middle"
                                className="text-xs fill-gray-700 font-bold"
                              >
                                {week.count}
                              </text>
                            )
                          })}
                        </>
                      )
                    })()}
                  </svg>
                )}
              </div>
              {weeklyPilgrimData.length > 0 && (
                <div className="mt-4 text-center">
                  <p className="text-sm text-gray-600">
                    Totaal actieve pelgrims: <span className="font-semibold text-yellow-600">{weeklyPilgrimData[weeklyPilgrimData.length - 1]?.count || 0}</span>
                  </p>
                </div>
              )}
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
