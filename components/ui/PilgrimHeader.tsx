"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import { setCurrentOrganisatieId } from '@/lib/organisationStorage'
import OrganisationSelectModal from './OrganisationSelectModal'
import type { UserOrganisation } from '@/lib/types'

interface PilgrimHeaderProps {
  currentPage?: string
}

export default function PilgrimHeader({ currentPage = 'dashboard' }: PilgrimHeaderProps) {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [showUserDropdown, setShowUserDropdown] = useState(false)
  const [showOrganisationModal, setShowOrganisationModal] = useState(false)
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([])
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false)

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

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement
      if (!target.closest('.relative')) {
        setShowUserDropdown(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const handleSwitchOrganisation = () => {
    setShowUserDropdown(false)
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

  const getNavLinkClass = (page: string) => {
    const baseClass = "text-gray-700 hover:text-yellow-400 transition-colors"
    const activeClass = "border-b-2 border-yellow-400"
    
    if (currentPage === page) {
      return `${baseClass} ${activeClass}`
    }
    
    return baseClass
  }

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          {/* Logo */}
          <div className="flex items-center">
            <button onClick={() => router.push('/dashboard/pilgrim')} className="hover:opacity-80 transition-opacity">
              <Logo size="md" showTagline={false} />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex space-x-8">
            <a href="/dashboard/pilgrim" className={getNavLinkClass('dashboard')}>
              Dashboard
            </a>
            <a href="/dashboard/pilgrim/reizen" className={getNavLinkClass('reizen')}>
              Mijn reizen
            </a>
            <a href="/dashboard/pilgrim/boekingen" className={getNavLinkClass('boekingen')}>
              Boekingen
            </a>
            <a href="/dashboard/pilgrim/profiel" className={getNavLinkClass('profiel')}>
              Profiel
            </a>
          </nav>

          {/* User Profile */}
          <div className="relative">
            <button
              onClick={() => setShowUserDropdown(!showUserDropdown)}
              className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center hover:bg-yellow-500 transition-colors"
            >
              <svg className="w-5 h-5 text-gray-700" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
              </svg>
            </button>

            {showUserDropdown && (
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg py-1 z-50 border border-gray-200">
                <button
                  onClick={() => {
                    setShowUserDropdown(false)
                    router.push('/dashboard/pilgrim/profiel')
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
                  onClick={() => {
                    setShowUserDropdown(false)
                    handleSignOut()
                  }}
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Uitloggen
                </button>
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
