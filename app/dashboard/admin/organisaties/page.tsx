"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import type { Organisatie } from "@/lib/types"
import Logo from "@/components/ui/Logo"

export default function OrganisatiesPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [organisaties, setOrganisaties] = useState<Organisatie[]>([])
  const [organisatiesLoading, setOrganisatiesLoading] = useState(true)
  const [organisatiesError, setOrganisatiesError] = useState("")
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

  // Load organisaties
  useEffect(() => {
    const loadOrganisaties = async () => {
      try {
        setOrganisatiesLoading(true)
        setOrganisatiesError("")
        console.log('Loading organisaties...')
        console.log('Current user:', user)
        
        // Check if user is admin
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*')
          .eq('auth_user_id', user?.id)
          .single()
        
        console.log('User data from database:', { userData, userError })
        
        if (userError) {
          console.error('User not found in database:', userError)
          throw new Error('User not found in database. Please make sure you are added as an admin user.')
        }
        
        if (userData?.role !== 'admin') {
          throw new Error('User does not have admin role')
        }
        
        const data = await organisatieService.getAll()
        console.log('Organisaties loaded:', data)
        setOrganisaties(data)
      } catch (error) {
        console.error('Error loading organisaties:', error)
        console.error('Error details:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          error: error
        })
        setOrganisatiesError(error instanceof Error ? error.message : 'Er is een onbekende fout opgetreden')
      } finally {
        setOrganisatiesLoading(false)
      }
    }

    if (user) {
      loadOrganisaties()
    }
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

  const handleToevoegen = () => {
    router.push("/dashboard/admin/organisaties/nieuw")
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
              <a href="/dashboard/admin" className="text-gray-600 hover:text-gray-800 transition-colors">Dashboard</a>
              <div className="relative dropdown-container">
                <button
                  onClick={() => setShowBeheerDropdown(!showBeheerDropdown)}
                  className="text-gray-800 font-medium border-b-2 border-yellow-400 pb-1 flex items-center space-x-1"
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
                      <a href="/dashboard/admin/organisaties" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors bg-yellow-50">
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
        {/* Page Title and Actions */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-gray-800">Organisaties</h1>
          <div className="flex items-center space-x-4">
            {/* Search Bar */}
            <div className="relative">
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              />
              <svg className="absolute left-3 top-2.5 h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            
            {/* Add Button */}
            <button
              onClick={handleToevoegen}
              className="bg-yellow-400 text-white font-medium px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors"
            >
              Toevoegen
            </button>
          </div>
        </div>

        {/* Error Message */}
        {organisatiesError && (
          <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm mb-6">
            <div className="flex items-center">
              <svg className="w-5 h-5 mr-2" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              {organisatiesError}
            </div>
          </div>
        )}

        {/* Organizations Table */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-4 px-6 text-gray-800 font-medium">
                    <div className="flex items-center space-x-1">
                      <span>Bedrijfsnaam</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                      </svg>
                    </div>
                  </th>
                  <th className="text-left py-4 px-6 text-gray-800 font-medium">
                    <div className="flex items-center space-x-1">
                      <span>Plaats</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                      </svg>
                    </div>
                  </th>
                  <th className="text-left py-4 px-6 text-gray-800 font-medium">Mail</th>
                  <th className="text-left py-4 px-6 text-gray-800 font-medium">Telefoon</th>
                  <th className="text-left py-4 px-6 text-gray-800 font-medium">Contactpersoon</th>
                  <th className="text-left py-4 px-6 text-gray-800 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {organisatiesLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-gray-500">
                      <div className="flex flex-col items-center space-y-2">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400"></div>
                        <p>Organisaties laden...</p>
                      </div>
                    </td>
                  </tr>
                ) : organisaties.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-gray-500">
                      <div className="flex flex-col items-center space-y-2">
                        <svg className="w-12 h-12 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                        </svg>
                        <p className="text-lg font-medium">Geen organisaties gevonden</p>
                        <p className="text-sm">Klik op "Toevoegen" om je eerste organisatie aan te maken</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  organisaties
                    .filter(org => 
                      org.bedrijfsnaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      org.plaats.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      org.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      org.contact_voornaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      org.contact_achternaam.toLowerCase().includes(searchTerm.toLowerCase())
                    )
                    .map((organisatie) => (
                      <tr key={organisatie.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-4 px-6">
                          <div className="font-medium text-gray-900">{organisatie.bedrijfsnaam}</div>
                        </td>
                        <td className="py-4 px-6 text-gray-600">{organisatie.plaats}</td>
                        <td className="py-4 px-6 text-gray-600">{organisatie.email}</td>
                        <td className="py-4 px-6 text-gray-600">{organisatie.telefoon || '-'}</td>
                        <td className="py-4 px-6 text-gray-600">
                          {organisatie.contact_voornaam} {organisatie.contact_achternaam}
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center space-x-2">
                            <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                              organisatie.status === 'actief' 
                                ? 'bg-green-100 text-green-800' 
                                : organisatie.status === 'inactief'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {organisatie.status}
                            </span>
                            <button 
                              onClick={() => router.push(`/dashboard/admin/organisaties/${organisatie.id}`)}
                              className="text-yellow-400 hover:text-yellow-600 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  )
}
