"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import Logo from "@/components/ui/Logo"

export default function AdminDashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)
  const [activeOrganisatiesCount, setActiveOrganisatiesCount] = useState(0)
  const [metricsLoading, setMetricsLoading] = useState(true)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setLoading(false)
      
      if (!user) {
        router.push("/login")
      }
      // TODO: Add role check - redirect if not admin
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

  // Load metrics
  useEffect(() => {
    const loadMetrics = async () => {
      if (!user) return
      
      try {
        setMetricsLoading(true)
        const count = await organisatieService.getActiveCount()
        setActiveOrganisatiesCount(count)
      } catch (error) {
        console.error('Error loading metrics:', error)
      } finally {
        setMetricsLoading(false)
      }
    }

    loadMetrics()
  }, [user])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showBeheerDropdown) {
        const target = event.target as Element
        if (!target.closest('.dropdown-container')) {
          setShowBeheerDropdown(false)
        }
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showBeheerDropdown])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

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
              <Logo size="lg" showTagline={false} />
            </div>

            {/* Navigation Links */}
            <nav className="hidden md:flex space-x-8">
              <a href="#" className="text-gray-800 font-medium border-b-2 border-yellow-400 pb-1">Dashboard</a>
              <div className="relative dropdown-container">
                <button
                  onClick={() => setShowBeheerDropdown(!showBeheerDropdown)}
                  className="text-gray-600 hover:text-gray-800 transition-colors flex items-center space-x-1"
                >
                  <span>Beheer</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                
                {/* Dropdown Menu */}
                {showBeheerDropdown && (
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                    <div className="py-1">
                      <a href="/dashboard/admin/organisaties" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Organisaties
                      </a>
                      <a href="#" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Gebruikers
                      </a>
                      <a href="#" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Abonnementen
                      </a>
                    </div>
                  </div>
                )}
              </div>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Berichten</a>
            </nav>

            {/* User Profile */}
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-800">Anass</p>
              </div>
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
        {/* Key Metrics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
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

          {/* Active Pilgrims */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve pelgrims</h3>
            <p className="text-4xl font-bold text-yellow-400">559</p>
          </div>

          {/* Active Trips */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 text-center">
            <h3 className="text-lg font-semibold text-gray-800 mb-2">Actieve reizen</h3>
            <p className="text-4xl font-bold text-yellow-400">13</p>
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
