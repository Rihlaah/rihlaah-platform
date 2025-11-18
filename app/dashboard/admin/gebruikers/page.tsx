"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Logo from '@/components/ui/Logo'
import AdminHeader from '@/components/ui/AdminHeader'
import { hasRole } from '@/lib/roleUtils'
import type { UserWithOrganisatie } from '@/lib/types'

export default function GebruikersPage() {
  const router = useRouter()
  const [users, setUsers] = useState<UserWithOrganisatie[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'role' | 'status'>('voornaam')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true)
        setError(null)
        
        console.log('=== STARTING USER LOAD ===')
        
        // Get Supabase client to get access token
        const { supabase } = await import('@/lib/supabaseClient')
        const { data: { user } } = await supabase.auth.getUser()
        
        console.log('Auth user:', user)
        
        if (!user) {
          throw new Error('Not authenticated')
        }
        
        console.log('Loading users for authenticated user:', user.id)
        
        // Get access token from Supabase session
        const { data: { session } } = await supabase.auth.getSession()
        if (!session?.access_token) {
          throw new Error('No session found')
        }
        
        // Fetch users from API route (uses admin client, bypasses RLS)
        console.log('Fetching users from API route...')
        const response = await fetch('/api/admin/users', {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        })
        
        if (!response.ok) {
          const errorData = await response.json()
          throw new Error(errorData.error || `Failed to fetch users: ${response.statusText}`)
        }
        
        const data = await response.json()
        console.log('Users loaded successfully:', data.length, 'users')
        setUsers(data)
        
        console.log('=== USER LOAD COMPLETE ===')
      } catch (error) {
        console.error('=== ERROR IN USER LOAD ===')
        console.error('Error loading users:', error)
        setError(`Er is een fout opgetreden bij het laden van de gebruikers: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
      } finally {
        setLoading(false)
      }
    }

    loadUsers()
  }, [])



  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getRoleDisplayName = (role: string[] | string) => {
    // Handle both array (new) and string (old) formats for backward compatibility
    const roles = Array.isArray(role) ? role : [role]
    
    // Return primary role (first role) for display
    if (roles.length === 0) return 'Onbekend'
    
    const primaryRole = roles[0]
    switch (primaryRole) {
      case 'admin': return 'Admin'
      case 'organisator': return 'Organisator'
      case 'guide': return 'Begeleider'
      case 'pilgrim': return 'Pelgrim'
      default: return primaryRole
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'actief': return 'bg-green-100 text-green-800'
      case 'inactief': return 'bg-red-100 text-red-800'
      case 'pending': return 'bg-yellow-100 text-yellow-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

  const handleSort = (field: 'voornaam' | 'achternaam' | 'role' | 'status') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const getSortedUsers = () => {
    return [...users].sort((a, b) => {
      let aValue: string
      let bValue: string
      
      switch (sortField) {
        case 'voornaam':
          aValue = (a.voornaam || '').toLowerCase()
          bValue = (b.voornaam || '').toLowerCase()
          break
        case 'achternaam':
          aValue = (a.achternaam || '').toLowerCase()
          bValue = (b.achternaam || '').toLowerCase()
          break
        case 'role':
          aValue = getRoleDisplayName(a.role).toLowerCase()
          bValue = getRoleDisplayName(b.role).toLowerCase()
          break
        case 'status':
          aValue = a.status.toLowerCase()
          bValue = b.status.toLowerCase()
          break
        default:
          aValue = ''
          bValue = ''
      }
      
      if (sortDirection === 'asc') {
        return aValue.localeCompare(bValue)
      } else {
        return bValue.localeCompare(aValue)
      }
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="gebruikers" />
        
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
            <div className="h-10 bg-gray-200 rounded w-64 mb-6"></div>
            <div className="bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="p-6">
                <div className="space-y-4">
                  {[...Array(5)].map((_, i) => (
                    <div key={i} className="h-16 bg-gray-200 rounded"></div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruikers" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Gebruikers</h1>
            <p className="text-gray-600 mt-1">{users.length} gebruikers</p>
          </div>
          <div className="relative">
            <input
              type="text"
              placeholder="Zoeken"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-64 pl-4 pr-10 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
            />
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none">
              <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <button 
                      onClick={() => handleSort('voornaam')}
                      className="flex items-center space-x-1 hover:text-yellow-600 transition-colors"
                    >
                      <span>Voornaam</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        {sortField === 'voornaam' && sortDirection === 'asc' ? (
                          <path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                        ) : sortField === 'voornaam' && sortDirection === 'desc' ? (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        ) : (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        )}
                      </svg>
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <button 
                      onClick={() => handleSort('achternaam')}
                      className="flex items-center space-x-1 hover:text-yellow-600 transition-colors"
                    >
                      <span>Achternaam</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        {sortField === 'achternaam' && sortDirection === 'asc' ? (
                          <path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                        ) : sortField === 'achternaam' && sortDirection === 'desc' ? (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        ) : (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        )}
                      </svg>
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <button 
                      onClick={() => handleSort('role')}
                      className="flex items-center space-x-1 hover:text-yellow-600 transition-colors"
                    >
                      <span>Rol</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        {sortField === 'role' && sortDirection === 'asc' ? (
                          <path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                        ) : sortField === 'role' && sortDirection === 'desc' ? (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        ) : (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        )}
                      </svg>
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <button 
                      onClick={() => handleSort('status')}
                      className="flex items-center space-x-1 hover:text-yellow-600 transition-colors"
                    >
                      <span>Status</span>
                      <svg className="w-3 h-3 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                        {sortField === 'status' && sortDirection === 'asc' ? (
                          <path fillRule="evenodd" d="M14.707 12.707a1 1 0 01-1.414 0L10 9.414l-3.293 3.293a1 1 0 01-1.414-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 010 1.414z" clipRule="evenodd" />
                        ) : sortField === 'status' && sortDirection === 'desc' ? (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        ) : (
                          <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
                        )}
                      </svg>
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <span>Reisorganisatie</span>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    <span>Laatste activiteit</span>
                  </th>
                  <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    {/* Empty header - no column name */}
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {getSortedUsers()
                  .filter(user => {
                    if (!searchTerm.trim()) {
                      return true // Show all users if search is empty
                    }
                    
                    const search = searchTerm.toLowerCase().trim()
                    const voornaam = (user.voornaam || '').toLowerCase().trim()
                    const achternaam = (user.achternaam || '').toLowerCase().trim()
                    
                    // Search only in voornaam and achternaam - must start with search term
                    return voornaam.startsWith(search) || 
                           achternaam.startsWith(search)
                  })
                  .map((user) => (
                  <tr key={user.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                      {user.voornaam || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {user.achternaam || '-'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {getRoleDisplayName(user.role)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(user.status)}`}>
                        {user.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {hasRole(user.role, 'admin') ? (
                        <span className="text-gray-400">-</span>
                      ) : (
                        user.organisatie?.bedrijfsnaam || '-'
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                      {user.last_login ? formatDate(user.last_login) : 'Nog nooit ingelogd'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      <button 
                        onClick={() => router.push(`/dashboard/admin/gebruikers/${user.id}`)}
                        className="text-yellow-400 hover:text-yellow-600 transition-colors"
                      >
                        <img 
                          src="/Arrow_icon.png" 
                          alt="Navigate" 
                          className="w-[40px] h-[40px]"
                        />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {getSortedUsers().filter(user => {
          if (!searchTerm.trim()) {
            return true // Show all users if search is empty
          }
          
          const search = searchTerm.toLowerCase().trim()
          const voornaam = (user.voornaam || '').toLowerCase().trim()
          const achternaam = (user.achternaam || '').toLowerCase().trim()
          
          // Search only in voornaam and achternaam - must start with search term
          return voornaam.startsWith(search) || 
                 achternaam.startsWith(search)
        }).length === 0 && !loading && (
          <div className="text-center py-12">
            <p className="text-gray-500">Geen gebruikers gevonden.</p>
          </div>
        )}
      </main>
    </div>
  )
}
