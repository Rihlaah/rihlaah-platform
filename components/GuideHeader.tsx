'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import { setCurrentOrganisatieId } from '@/lib/organisationStorage'
import OrganisationSelectModal from '@/components/ui/OrganisationSelectModal'
import type { UserOrganisation } from '@/lib/types'
import Logo from '@/components/ui/Logo'

export default function GuideHeader() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [showOrganisationModal, setShowOrganisationModal] = useState(false)
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([])
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false)
  const [user, setUser] = useState<any>(null)
  const router = useRouter()

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      
      // Check if user has multiple organisations
      if (user) {
        try {
          const organisations = await userService.getUserOrganisations(user.id)
          setHasMultipleOrganisations(organisations.length > 1)
          if (organisations.length > 1) {
            setUserOrganisations(organisations)
          }
        } catch (error) {
          console.error('Error fetching user organisations:', error)
        }
      }
    }
    getUser()
  }, [])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleLogoClick = () => {
    router.push('/dashboard/guide')
  }

  const handleSwitchOrganisation = () => {
    setIsDropdownOpen(false)
    setShowOrganisationModal(true)
  }

  const handleOrganisationSelect = async (organisatieId: string) => {
    if (!user) return
    
    setShowOrganisationModal(false)
    
    try {
      // Save selected organisation
      setCurrentOrganisatieId(organisatieId)
      
      // Reload page to refresh data with new organisation context
      window.location.reload()
    } catch (error) {
      console.error('Error switching organisation:', error)
    }
  }

  return (
    <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <div className="flex items-center">
            <button onClick={handleLogoClick} className="flex items-center">
              <Logo size="md" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="hidden md:flex space-x-8">
            <button
              onClick={() => router.push('/dashboard/guide')}
              className="text-gray-700 hover:text-gray-900 px-3 py-2 text-sm font-medium border-b-2 border-transparent hover:border-gray-300 transition-colors"
            >
              Dashboard
            </button>
            <button
              onClick={() => router.push('/dashboard/guide/profiel')}
              className="text-gray-700 hover:text-gray-900 px-3 py-2 text-sm font-medium border-b-2 border-transparent hover:border-gray-300 transition-colors"
            >
              Mijn Profiel
            </button>
            <button
              onClick={() => router.push('/dashboard/guide/reizen')}
              className="text-gray-700 hover:text-gray-900 px-3 py-2 text-sm font-medium border-b-2 border-transparent hover:border-gray-300 transition-colors"
            >
              Mijn Reizen
            </button>
          </nav>

          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center text-sm rounded-full focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-400"
            >
              <div className="h-8 w-8 rounded-full bg-yellow-400 flex items-center justify-center">
                <span className="text-sm font-medium text-gray-900">G</span>
              </div>
            </button>

            {isDropdownOpen && (
              <div className="origin-top-right absolute right-0 mt-2 w-48 rounded-md shadow-lg bg-white ring-1 ring-black ring-opacity-5 focus:outline-none">
                <div className="py-1">
                  <button
                    onClick={() => {
                      setIsDropdownOpen(false)
                      router.push('/dashboard/guide/profiel')
                    }}
                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    Profiel
                  </button>
                  {hasMultipleOrganisations && (
                    <button
                      onClick={handleSwitchOrganisation}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    >
                      Organisatie wisselen
                    </button>
                  )}
                  <button
                    onClick={handleSignOut}
                    className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                  >
                    Uitloggen
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <OrganisationSelectModal
        isOpen={showOrganisationModal}
        organisations={userOrganisations}
        onSelect={handleOrganisationSelect}
        onClose={() => setShowOrganisationModal(false)}
      />
    </header>
  )
}
