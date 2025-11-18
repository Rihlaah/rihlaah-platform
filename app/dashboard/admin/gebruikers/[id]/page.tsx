"use client"

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Logo from '@/components/ui/Logo'
import AdminHeader from '@/components/ui/AdminHeader'
import ConfirmationModal from '@/components/ui/ConfirmationModal'
import { userService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import { hasRole } from '@/lib/roleUtils'
import type { UserWithOrganisatie } from '@/lib/types'

export default function GebruikerProfielPage() {
  const router = useRouter()
  const params = useParams()
  const userId = params.id as string

  const [user, setUser] = useState<UserWithOrganisatie | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [groupName, setGroupName] = useState<string | null>(null)
  const [guideName, setGuideName] = useState<string | null>(null)
  const [guideTrips, setGuideTrips] = useState<string[]>([])
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [formData, setFormData] = useState({
    voornaam: '',
    achternaam: '',
    email: '',
    status: 'actief' as 'actief' | 'inactief' | 'pending'
  })

  useEffect(() => {
    const loadUser = async () => {
      if (!userId) return
      
      try {
        setLoading(true)
        const data = await userService.getByDatabaseId(userId)
        setUser(data)
        setFormData({
          voornaam: data.voornaam || '',
          achternaam: data.achternaam || '',
          email: data.email,
          status: data.status
        })
        
        // If this is a pilgrim, get their group and guide info via API route
        if (hasRole(data.role, 'pilgrim')) {
          try {
            const response = await fetch(`/api/users/${userId}/group-guide`)
            if (response.ok) {
              const result = await response.json()
              setGroupName(result.groupName || null)
              setGuideName(result.guideName || null)
            }
          } catch (error) {
            console.error('Error fetching group and guide info:', error)
          }
        }
        
        // If this is a guide, get their active trips with groups via API route
        if (hasRole(data.role, 'guide')) {
          try {
            const response = await fetch(`/api/users/${userId}/guide-trips`)
            if (response.ok) {
              const result = await response.json()
              setGuideTrips(result.trips || [])
            }
          } catch (error) {
            console.error('Error fetching guide trips:', error)
          }
        }
      } catch (error) {
        console.error('Error loading user:', error)
        setError('Er is een fout opgetreden bij het laden van de gebruiker.')
      } finally {
        setLoading(false)
      }
    }

    loadUser()
  }, [userId])

  const handleSave = async () => {
    if (!user) return

    try {
      setSaving(true)
      setError(null)
      
      // Get access token for authorization
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }
      
      // Use API route which handles updates for all user roles (pilgrims, guides, organisatoren, admins)
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`,
        },
        body: JSON.stringify(formData),
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update user')
      }
      
      const result = await response.json()
      
      // Show warning if some updates failed (non-blocking)
      if (result.warning) {
        console.warn('[Admin User Update] Warning:', result.warning)
        // Optionally show a non-blocking warning to the user
      }
      
      // Reload user data
      const updatedUser = await userService.getByDatabaseId(userId)
      setUser(updatedUser)
      setEditing(false)
    } catch (error) {
      console.error('Error saving user:', error)
      setError(error instanceof Error ? error.message : 'Er is een fout opgetreden bij het opslaan van de gebruiker.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (user) {
      setFormData({
        voornaam: user.voornaam || '',
        achternaam: user.achternaam || '',
        email: user.email,
        status: user.status
      })
    }
    setEditing(false)
  }

  const handleDeleteClick = () => {
    setShowDeleteModal(true)
  }

  const handleDeleteConfirm = async () => {
    if (!user) return
    
    setShowDeleteModal(false)
    setDeleting(true)
    setError(null)
    
    try {
      // Call API route to delete user (uses Supabase admin client)
      // For admin users, the API will check if there are other admins
      const response = await fetch(`/api/users/${user.id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete user')
      }

      const result = await response.json()
      console.log('User deleted successfully:', result)
      
      // Show warning if auth user could not be deleted
      if (result.warning) {
        console.warn('Warning during deletion:', result.details)
        setError(`Gebruiker verwijderd, maar auth user kon niet worden verwijderd: ${result.details}`)
        setDeleting(false)
        return
      }
      
      router.push('/dashboard/admin/gebruikers')
    } catch (error) {
      console.error('Error deleting user:', error)
      setError(`Er is een fout opgetreden bij het verwijderen van de gebruiker: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
      setDeleting(false)
    }
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const getRoleDisplayName = (role: string) => {
    switch (role) {
      case 'admin': return 'Admin'
      case 'organisator': return 'Organisator'
      case 'guide': return 'Begeleider'
      case 'pilgrim': return 'Pelgrim'
      default: return role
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

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="gebruiker-profiel" />
        
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-8"></div>
            <div className="space-y-8">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
                  <div className="h-6 bg-gray-200 rounded w-32 mb-4"></div>
                  <div className="space-y-3">
                    <div className="h-4 bg-gray-200 rounded w-full"></div>
                    <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                    <div className="h-4 bg-gray-200 rounded w-1/2"></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Gebruiker niet gevonden</h1>
          <button 
            onClick={() => router.push('/dashboard/admin/gebruikers')}
            className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
          >
            Terug naar gebruikers
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="gebruiker-profiel" />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">Gebruikerprofiel</h1>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
            {error}
          </div>
        )}

        <div className="space-y-8">
          {/* Persoonsgegevens */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-semibold text-gray-900">Persoonsgegevens</h2>
              {!editing && (
                <button
                  onClick={() => setEditing(true)}
                  className="text-yellow-400 hover:text-yellow-600 text-sm font-medium"
                >
                  Bewerken
                </button>
              )}
            </div>

            {editing ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Voornaam</label>
                    <input
                      type="text"
                      value={formData.voornaam}
                      onChange={(e) => setFormData({ ...formData, voornaam: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Achternaam</label>
                    <input
                      type="text"
                      value={formData.achternaam}
                      onChange={(e) => setFormData({ ...formData, achternaam: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as 'actief' | 'inactief' | 'pending' })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
                <div className="flex space-x-3">
                  <button
                    onClick={handleSave}
                    disabled={saving}
                    className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                  <button
                    onClick={handleCancel}
                    className="bg-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-400 transition-colors"
                  >
                    Annuleren
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Voornaam</label>
                    <p className="text-gray-900">{user.voornaam || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Achternaam</label>
                    <p className="text-gray-900">{user.achternaam || '-'}</p>
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">E-mail adres</label>
                  <p className="text-gray-900">{user.email}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Status</label>
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(user.status)}`}>
                    {user.status}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Systeemgegevens */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">Systeemgegevens</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-500 mb-1">Aanmaakdatum</label>
                <p className="text-gray-900">{formatDate(user.created_at)}</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-500 mb-1">Aangemaakt door</label>
                <p className="text-gray-900">
                  {user.created_by_user 
                    ? (hasRole((user.created_by_user as any).role, 'admin')
                        ? 'Systeem admin'
                        : (() => {
                            const name = `${user.created_by_user.voornaam || ''} ${user.created_by_user.achternaam || ''}`.trim()
                            return name || 'Onbekend'
                          })())
                    : (user.created_by 
                        ? 'Systeem' // created_by is set but join failed or user deleted
                        : 'Systeem') // created_by is null - system created
                  }
                </p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-500 mb-1">Laatste activiteit</label>
                <p className="text-gray-900">{user.last_login ? formatDate(user.last_login) : 'Nog nooit ingelogd'}</p>
              </div>
            </div>
          </div>

          {/* Organisatiegegevens - Only show for organisators */}
          {hasRole(user.role, 'organisator') && (
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">Organisatiegegevens</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Organisatie</label>
                  {user.organisatie?.bedrijfsnaam ? (
                    <button
                      onClick={() => router.push(`/dashboard/admin/organisaties/${user.organisatie?.id}`)}
                      className="text-yellow-400 hover:text-yellow-600 transition-colors font-medium"
                    >
                      {user.organisatie.bedrijfsnaam}
                    </button>
                  ) : (
                    <p className="text-gray-900">Nog niet gekoppeld</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reisgegevens - Only show for non-admin, non-organisator users */}
          {!hasRole(user.role, 'admin') && !hasRole(user.role, 'organisator') && (
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <h2 className="text-xl font-semibold text-gray-900 mb-6">Reisgegevens</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Reisbureau</label>
                  <p className="text-gray-900">{user.organisatie?.bedrijfsnaam || 'Nog niet gekoppeld'}</p>
                </div>
                
                {/* For guides: show active trips with groups */}
                {hasRole(user.role, 'guide') ? (
                  <div>
                    <label className="block text-sm font-medium text-gray-500 mb-1">Reizen</label>
                    {guideTrips.length > 0 ? (
                      <ul className="space-y-1">
                        {guideTrips.map((trip, index) => (
                          <li key={index} className="text-gray-900">
                            {trip}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-gray-900">Geen actieve reizen</p>
                    )}
                  </div>
                ) : (
                  <>
                    {/* For pilgrims: show group and guide */}
                    <div>
                      <label className="block text-sm font-medium text-gray-500 mb-1">Groep</label>
                      <p className="text-gray-900">{groupName || 'Nog niet gekoppeld'}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-500 mb-1">Begeleider</label>
                      <p className="text-gray-900">{guideName || 'Nog niet toegekend'}</p>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {/* Acties */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <h2 className="text-xl font-semibold text-gray-900 mb-6">Acties</h2>
            <div className="flex flex-wrap gap-3">
              <button className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                Uitnodiging versturen
              </button>
              <button className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors">
                Wachtwoord resetten
              </button>
              <button 
                onClick={handleDeleteClick}
                disabled={deleting}
                className="bg-red-500 text-white px-4 py-2 rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
              >
                {deleting ? 'Verwijderen...' : 'Verwijder'}
              </button>
            </div>
          </div>
        </div>

        <ConfirmationModal
          isOpen={showDeleteModal}
          title="Gebruiker Verwijderen"
          message={
            hasRole(user.role, 'admin')
              ? "Weet je zeker dat je deze admin wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
              : "Weet je zeker dat je deze gebruiker wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt. Typ 'verwijder' om te bevestigen."
          }
          confirmButtonText="Verwijderen"
          cancelButtonText="Annuleren"
          requireTextInput={true}
          confirmationText="verwijder"
          onConfirm={handleDeleteConfirm}
          onCancel={() => setShowDeleteModal(false)}
          isLoading={deleting}
        />
      </main>
    </div>
  )
}
