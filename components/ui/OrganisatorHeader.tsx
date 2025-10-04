"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Logo from './Logo'
import { supabase } from '@/lib/supabaseClient'

interface OrganisatorHeaderProps {
  currentPage?: string
}

export default function OrganisatorHeader({ currentPage = 'dashboard' }: OrganisatorHeaderProps) {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [showUserDropdown, setShowUserDropdown] = useState(false)

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
    }
    getUser()
  }, [])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
  }

  const getNavLinkClass = (page: string) => {
    const baseClass = "text-gray-700 hover:text-yellow-400 transition-colors"
    const activeClass = "text-yellow-400 border-b-2 border-yellow-400"
    
    if (currentPage === page) {
      return `${baseClass} ${activeClass}`
    }
    
    return baseClass
  }

  return (
    <header className="sticky top-0 z-50 bg-white shadow-sm border-b border-gray-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo */}
          <div className="flex-shrink-0">
            <button onClick={() => router.push('/dashboard/organisator')} className="hover:opacity-80 transition-opacity">
              <Logo size="medium" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="hidden md:flex space-x-8">
            <button
              onClick={() => router.push('/dashboard/organisator')}
              className={getNavLinkClass('dashboard')}
            >
              Dashboard
            </button>
            <button
              onClick={() => router.push('/dashboard/organisator/reizen')}
              className={getNavLinkClass('reizen')}
            >
              Reizen
            </button>
            <button
              onClick={() => router.push('/dashboard/organisator/boekingen')}
              className={getNavLinkClass('boekingen')}
            >
              Boekingen
            </button>
            <button
              onClick={() => router.push('/dashboard/organisator/beheer')}
              className={getNavLinkClass('beheer')}
            >
              Beheer
            </button>
            <button
              onClick={() => router.push('/dashboard/organisator/mijn-organisatie')}
              className={getNavLinkClass('mijn-organisatie')}
            >
              Mijn organisatie
            </button>
            <button
              onClick={() => router.push('/dashboard/organisator/feedback')}
              className={getNavLinkClass('feedback')}
            >
              Feedback
            </button>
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
                  className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                >
                  Profiel
                </button>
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
    </header>
  )
}
