"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'

interface AdminHeaderProps {
  currentPage?: 'dashboard' | 'finance' | 'organisaties' | 'gebruikers' | 'abonnementen' | 'berichten' | 'organisatie-profiel' | 'nieuwe-organisatie' | 'gebruiker-profiel' | 'organisator-profiel' | 'plan-profiel' | 'abonnement-profiel'
}

export default function AdminHeader({ currentPage = 'dashboard' }: AdminHeaderProps) {
  const router = useRouter()
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)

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
    const { supabase } = await import('@/lib/supabaseClient')
    await supabase.auth.signOut()
    router.push('/')
  }

  const getNavLinkClass = (page: string) => {
    const baseClass = "transition-colors"
    
    // Check if current page matches or if it's a beheer page
    const isActive = page === currentPage || 
      (page === 'beheer' && ['organisaties', 'gebruikers', 'abonnementen', 'organisatie-profiel', 'nieuwe-organisatie', 'gebruiker-profiel', 'organisator-profiel', 'plan-profiel', 'abonnement-profiel'].includes(currentPage))
    
    if (isActive) {
      return `${baseClass} text-gray-800 font-medium border-b-2 border-yellow-400 pb-1`
    }
    return `${baseClass} text-gray-600 hover:text-gray-800`
  }

  return (
    <header className="sticky top-0 z-50 bg-white border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center py-4">
          {/* Logo */}
          <div className="flex items-center">
            <button onClick={() => router.push('/dashboard/admin')} className="hover:opacity-80 transition-opacity">
              <Logo size="md" showTagline={false} />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex space-x-8">
            <a href="/dashboard/admin" className={getNavLinkClass('dashboard')}>
              Dashboard
            </a>
            <a href="/dashboard/admin/finance" className={getNavLinkClass('finance')}>
              Finance
            </a>
            <div className="relative dropdown-container">
              <button
                onClick={() => setShowBeheerDropdown(!showBeheerDropdown)}
                className={`${getNavLinkClass('beheer')} flex items-center space-x-1`}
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
                    <button
                      onClick={() => {
                        setShowBeheerDropdown(false)
                        router.push('/dashboard/admin/organisaties')
                      }}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                    >
                      Organisaties
                    </button>
                    <button
                      onClick={() => {
                        setShowBeheerDropdown(false)
                        router.push('/dashboard/admin/gebruikers')
                      }}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors"
                    >
                      Gebruikers
                    </button>
                    <button
                      onClick={() => {
                        setShowBeheerDropdown(false)
                        router.push('/dashboard/admin/abonnementen')
                      }}
                      className={`block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors ${['abonnementen', 'plan-profiel', 'abonnement-profiel'].includes(currentPage) ? 'bg-yellow-50 text-yellow-700' : ''}`}
                    >
                      Abonnementen
                    </button>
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
  )
}
