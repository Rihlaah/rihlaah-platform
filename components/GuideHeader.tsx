'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import { setCurrentOrganisatieId, getCurrentOrganisatieId } from '@/lib/organisationStorage'
import { setCurrentRole } from '@/lib/roleStorage'
import { getUserData } from '@/lib/authUtils'
import OrganisationSelectModal from '@/components/ui/OrganisationSelectModal'
import RoleSelectModal from '@/components/ui/RoleSelectModal'
import type { UserOrganisation } from '@/lib/types'
import Logo from '@/components/ui/Logo'

export default function GuideHeader() {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)
  const [showOrganisationModal, setShowOrganisationModal] = useState(false)
  const [showRoleModal, setShowRoleModal] = useState(false)
  const [userOrganisations, setUserOrganisations] = useState<UserOrganisation[]>([])
  const [userRoles, setUserRoles] = useState<string[]>([])
  const [hasMultipleOrganisations, setHasMultipleOrganisations] = useState(false)
  const [hasMultipleRoles, setHasMultipleRoles] = useState(false)
  const [user, setUser] = useState<any>(null)
  const router = useRouter()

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
    setIsDropdownOpen(false)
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
                  {hasMultipleRoles && (
                    <button
                      onClick={handleSwitchRole}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    >
                      Rol wisselen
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

      <RoleSelectModal
        isOpen={showRoleModal}
        roles={userRoles}
        onSelect={handleRoleSelect}
        onClose={() => setShowRoleModal(false)}
      />
    </header>
  )
}
