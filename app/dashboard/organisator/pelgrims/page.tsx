'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, pilgrimService } from '@/lib/database'
import type { Pilgrim } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import ConfirmationModal from '@/components/ui/ConfirmationModal'

export default function PelgrimsPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [pilgrims, setPilgrims] = useState<Pilgrim[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [pilgrimToDelete, setPilgrimToDelete] = useState<Pilgrim | null>(null)
  const [sortField, setSortField] = useState<'voornaam' | 'achternaam' | 'email' | 'accountstatus'>('achternaam')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const userData = await userService.getById(authUser.id)
        if (!userData) {
          router.push('/login')
          return
        }

        setUser(userData)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  useEffect(() => {
    if (user) {
      loadPilgrims()
    }
  }, [user])

  const loadPilgrims = async () => {
    if (!user?.organisatie_id) return

    try {
      const pilgrimsData = await pilgrimService.getByOrganisatieId(user.organisatie_id)
      setPilgrims(pilgrimsData)
    } catch (error) {
      console.error('Error loading pilgrims:', error)
      setError('Er is een fout opgetreden bij het laden van de pelgrims')
    }
  }

  const handleSort = (field: 'voornaam' | 'achternaam' | 'email' | 'accountstatus') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const sortedPilgrims = [...pilgrims].sort((a, b) => {
    const aValue = a[sortField]
    const bValue = b[sortField]
    
    if (sortDirection === 'asc') {
      return aValue < bValue ? -1 : aValue > bValue ? 1 : 0
    } else {
      return aValue > bValue ? -1 : aValue < bValue ? 1 : 0
    }
  })

  const handleDeleteClick = (pilgrim: Pilgrim) => {
    setPilgrimToDelete(pilgrim)
    setShowDeleteModal(true)
  }

  const handleDeleteConfirm = async () => {
    if (!pilgrimToDelete) return

    try {
      await pilgrimService.delete(pilgrimToDelete.id)
      await loadPilgrims()
      setShowDeleteModal(false)
      setPilgrimToDelete(null)
    } catch (error) {
      console.error('Error deleting pilgrim:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de pelgrim')
    }
  }

  const handleStatusToggle = async (pilgrim: Pilgrim) => {
    try {
      const newStatus = pilgrim.accountstatus === 'Actief' ? 'Inactief' : 'Actief'
      await pilgrimService.updateStatus(pilgrim.id, newStatus)
      await loadPilgrims()
    } catch (error) {
      console.error('Error updating pilgrim status:', error)
      setError('Er is een fout opgetreden bij het bijwerken van de status')
    }
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return '-'
    const date = new Date(dateString)
    return date.toLocaleDateString('nl-NL')
  }

  const getStatusColor = (status: string) => {
    return status === 'Actief' ? 'text-green-600 bg-green-100' : 'text-red-600 bg-red-100'
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="pelgrims" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg text-gray-600">Laden...</div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="pelgrims" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Pelgrims</h1>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="mb-6 flex justify-between items-center">
          <div className="text-sm text-gray-600">
            {pilgrims.length} pelgrim{pilgrims.length !== 1 ? 's' : ''} gevonden
          </div>
          <button
            onClick={() => router.push('/dashboard/organisator/pelgrims/nieuw')}
            className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
          >
            Nieuwe pelgrim
          </button>
        </div>

        {/* Pilgrims Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                  <th 
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('voornaam')}
                  >
                    <div className="flex items-center">
                      Voornaam
                      {sortField === 'voornaam' && (
                        <span className="ml-1">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('achternaam')}
                  >
                    <div className="flex items-center">
                      Achternaam
                      {sortField === 'achternaam' && (
                        <span className="ml-1">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                    onClick={() => handleSort('email')}
                  >
                    <div className="flex items-center">
                      E-mail adres
                      {sortField === 'email' && (
                        <span className="ml-1">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Mobiel
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                    Groep
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedPilgrims.map((pilgrim) => (
                  <tr key={pilgrim.id} className="hover:bg-gray-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex justify-center">
                        {pilgrim.profielfoto_url ? (
                          <img
                            src={pilgrim.profielfoto_url}
                            alt={`${pilgrim.voornaam} ${pilgrim.achternaam}`}
                            className="h-10 w-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-gray-300 flex items-center justify-center">
                            <span className="text-sm font-medium text-gray-700">
                              {pilgrim.voornaam.charAt(0)}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{pilgrim.voornaam}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{pilgrim.achternaam}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{pilgrim.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">{pilgrim.mobiel}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900">-</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <div className="flex items-center space-x-2">
                        <button
                          onClick={() => router.push(`/dashboard/organisator/pelgrims/${pilgrim.id}`)}
                          className="text-yellow-400 hover:text-yellow-500"
                        >
                          →
                        </button>
                        <button
                          onClick={() => handleStatusToggle(pilgrim)}
                          className={`px-2 py-1 text-xs rounded ${
                            pilgrim.accountstatus === 'Actief' 
                              ? 'bg-red-100 text-red-700 hover:bg-red-200' 
                              : 'bg-green-100 text-green-700 hover:bg-green-200'
                          }`}
                        >
                          {pilgrim.accountstatus === 'Actief' ? 'Deactiveren' : 'Activeren'}
                        </button>
                        <button
                          onClick={() => handleDeleteClick(pilgrim)}
                          className="text-red-600 hover:text-red-900"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {pilgrims.length === 0 && (
            <div className="text-center py-12">
              <div className="text-gray-500 text-lg">Geen pelgrims gevonden</div>
              <div className="text-gray-400 text-sm mt-2">Voeg je eerste pelgrim toe om te beginnen</div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      <ConfirmationModal
        isOpen={showDeleteModal}
        onCancel={() => setShowDeleteModal(false)}
        onConfirm={handleDeleteConfirm}
        title="Pelgrim verwijderen"
        message={`Weet je zeker dat je ${pilgrimToDelete?.voornaam} ${pilgrimToDelete?.achternaam} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`}
        confirmationText="verwijder"
        confirmButtonText="Verwijderen"
        cancelButtonText="Annuleren"
      />
    </div>
  )
}
