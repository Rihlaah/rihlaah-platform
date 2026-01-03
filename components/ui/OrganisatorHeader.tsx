"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import { setCurrentOrganisatieId, getCurrentOrganisatieId } from '@/lib/organisationStorage'
import { setCurrentRole } from '@/lib/roleStorage'
import { getUserData } from '@/lib/authUtils'
import OrganisationSelectModal from './OrganisationSelectModal'
import RoleSelectModal from './RoleSelectModal'
import type { UserOrganisation } from '@/lib/types'

interface OrganisatorHeaderProps {
  currentPage?: string
}

export default function OrganisatorHeader({ currentPage = 'dashboard' }: OrganisatorHeaderProps) {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [showUserDropdown, setShowUserDropdown] = useState(false)
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)
  const [showBoekingenDropdown, setShowBoekingenDropdown] = useState(false)
  const [showOrganisationModal, setShowOrganisationModal] = useState(false)
  const [showRoleModal, setShowRoleModal] = useState(false)
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([])
  const [userRoles, setUserRoles] = useState<string[]>([])
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false)
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false)

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      
      // Check if user has multiple organisations and roles
      if (user) {
        try {
          const organisations = await userService.getUserOrganisations(user.id)
          setHasMultipleOrganisations(organisations.length > 1)
          if (organisations.length > 1) {
            setUserOrganisations(organisations)
          }
          
          // Check if user has multiple roles within current organisation
          const currentOrganisatieId = getCurrentOrganisatieId()
          if (currentOrganisatieId) {
            const userData = await getUserData(user.id)
            if (userData) {
              const roles = Array.isArray(userData.role) ? userData.role : [userData.role]
              const nonAdminRoles = roles.filter(r => r !== 'admin')
              setHasMultipleRoles(nonAdminRoles.length > 1)
              if (nonAdminRoles.length > 1) {
                setUserRoles(nonAdminRoles)
              }
            }
          } else if (organisations.length === 1) {
            // Single organisation, check roles
            const userData = await getUserData(user.id)
            if (userData) {
              const roles = Array.isArray(userData.role) ? userData.role : [userData.role]
              const nonAdminRoles = roles.filter(r => r !== 'admin')
              setHasMultipleRoles(nonAdminRoles.length > 1)
              if (nonAdminRoles.length > 1) {
                setUserRoles(nonAdminRoles)
              }
            }
          }
        } catch (error) {
          console.error('Error fetching user organisations/roles:', error)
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
        setShowBeheerDropdown(false)
        setShowUserDropdown(false)
        setShowBoekingenDropdown(false)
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
      
      // Check if user has multiple roles in this organisation
      const userData = await getUserData(user.id)
      if (userData) {
        const roles = Array.isArray(userData.role) ? userData.role : [userData.role]
        const nonAdminRoles = roles.filter(r => r !== 'admin')
        
        if (nonAdminRoles.length > 1) {
          // Show role selection modal
          setUserRoles(nonAdminRoles)
          setShowRoleModal(true)
          return
        } else {
          // Single role, set it and reload
          const roleToUse = roles.includes('admin') ? 'admin' : nonAdminRoles[0]
          if (roleToUse) {
            setCurrentRole(roleToUse)
          }
        }
      }
      
      // Reload page to refresh data with new organisation context
      window.location.reload()
    } catch (error) {
      console.error('Error switching organisation:', error)
    }
  }

  const handleSwitchRole = () => {
    setShowUserDropdown(false)
    setShowRoleModal(true)
  }

  const handleRoleSelect = async (role: string) => {
    if (!user) return
    
    setShowRoleModal(false)
    
    try {
      // Save selected role
      setCurrentRole(role)
      
      // Redirect to appropriate dashboard
      if (role === 'organisator') {
        router.push('/dashboard/organisator')
      } else if (role === 'guide') {
        router.push('/dashboard/guide')
      } else if (role === 'pilgrim') {
        router.push('/dashboard/pilgrim')
      } else {
        // Reload page
        window.location.reload()
      }
    } catch (error) {
      console.error('Error switching role:', error)
    }
  }

  const getNavLinkClass = (page: string) => {
    const baseClass = "text-gray-700 hover:text-yellow-400 transition-colors"
    const activeClass = "border-b-2 border-yellow-400"
    
    // Check if current page is a beheer sub-page
    const isBeheerActive = currentPage === 'beheer' || currentPage === 'begeleiders' || currentPage === 'pelgrims'
    // Check if current page is a boekingen sub-page
    const isBoekingenActive = currentPage === 'boekingen' || currentPage === 'boekingen-overzicht' || currentPage === 'boekingen-statistieken' || currentPage === 'boekingen-instellingen' || currentPage === 'boekingen-kortingscodes'
    
    if (currentPage === page || (page === 'beheer' && isBeheerActive) || (page === 'boekingen' && isBoekingenActive)) {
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
            <button onClick={() => router.push('/dashboard/organisator')} className="hover:opacity-80 transition-opacity">
              <Logo size="md" showTagline={false} />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex space-x-8">
            <a href="/dashboard/organisator" className={getNavLinkClass('dashboard')}>
              Dashboard
            </a>
            <a href="/dashboard/organisator/reizen" className={getNavLinkClass('reizen')}>
              Reizen
            </a>
            <div className="relative">
              <button
                onClick={() => setShowBoekingenDropdown(!showBoekingenDropdown)}
                className={`${getNavLinkClass('boekingen')} flex items-center space-x-1`}
              >
                <span>Boekingen</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {showBoekingenDropdown && (
                <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                  <div className="py-1">
                    <a
                      href="/dashboard/organisator/boekingen/overzicht"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'boekingen-overzicht' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBoekingenDropdown(false)}
                    >
                      Overzicht
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/statistieken"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'boekingen-statistieken' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBoekingenDropdown(false)}
                    >
                      Statistieken
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/instellingen"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'boekingen-instellingen' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBoekingenDropdown(false)}
                    >
                      Instellingen
                    </a>
                    <a
                      href="/dashboard/organisator/boekingen/kortingscodes"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'boekingen-kortingscodes' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBoekingenDropdown(false)}
                    >
                      Kortingscodes
                    </a>
                  </div>
                </div>
              )}
            </div>
            <div className="relative">
              <button
                onClick={() => setShowBeheerDropdown(!showBeheerDropdown)}
                className={`${getNavLinkClass('beheer')} flex items-center space-x-1`}
              >
                <span>Beheer</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              
              {showBeheerDropdown && (
                <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                  <div className="py-1">
                    <a
                      href="/dashboard/organisator/begeleiders"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'begeleiders' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBeheerDropdown(false)}
                    >
                      Begeleiders
                    </a>
                    <a
                      href="/dashboard/organisator/pelgrims"
                      className={`block px-4 py-2 text-lg-custom transition-colors ${
                        currentPage === 'pelgrims' 
                          ? 'text-yellow-400 bg-yellow-50' 
                          : 'text-gray-700 hover:bg-gray-100'
                      }`}
                      onClick={() => setShowBeheerDropdown(false)}
                    >
                      Pelgrims
                    </a>
                  </div>
                </div>
              )}
            </div>
            <a href="/dashboard/organisator/mijn-organisatie" className={getNavLinkClass('mijn-organisatie')}>
              Mijn organisatie
            </a>
            <a href="/dashboard/organisator/feedback" className={getNavLinkClass('feedback')}>
              Feedback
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
                    router.push('/dashboard/organisator/profiel')
                  }}
                  className="block w-full text-left px-4 py-2 text-lg-custom text-gray-700 hover:bg-gray-100"
                >
                  Profiel
                </button>
                {hasMultipleOrganisations && (
                  <button
                    onClick={handleSwitchOrganisation}
                    className="block w-full text-left px-4 py-2 text-lg-custom text-gray-700 hover:bg-gray-100"
                  >
                    Organisatie wisselen
                  </button>
                )}
                {hasMultipleRoles && (
                  <button
                    onClick={handleSwitchRole}
                    className="block w-full text-left px-4 py-2 text-lg-custom text-gray-700 hover:bg-gray-100"
                  >
                    Rol wisselen
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowUserDropdown(false)
                    handleSignOut()
                  }}
                  className="block w-full text-left px-4 py-2 text-lg-custom text-gray-700 hover:bg-gray-100"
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

      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={handleRoleSelect}
        onClose={() => setShowRoleModal(false)}
      />
    </header>
  )
}
