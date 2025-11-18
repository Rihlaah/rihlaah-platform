'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, pilgrimService } from '@/lib/database'
import { getUserData } from '@/lib/authUtils'
import PilgrimHeader from '@/components/ui/PilgrimHeader'

export default function PilgrimProfielPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [pilgrim, setPilgrim] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editData, setEditData] = useState<any>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const userData = await getUserData(authUser.id)
        if (!userData) {
          router.push('/login')
          return
        }

        setUser(userData)

        // Get pilgrim data (use organisatie_id if available for multi-org support)
        const organisatieId = userData.organisatie_id
        const pilgrimData = await pilgrimService.getByAuthUserId(authUser.id, organisatieId || undefined)
        setPilgrim(pilgrimData)
        setEditData(pilgrimData)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  const handleSave = async () => {
    if (!pilgrim) return

    setSaving(true)
    setError(null)

    try {
      // Remove email from editData - email cannot be changed for pilgrims
      const { email, ...updateData } = editData
      
      await pilgrimService.update(pilgrim.id, updateData)
      const organisatieId = user.organisatie_id
      const updatedPilgrimData = await pilgrimService.getByAuthUserId(user.auth_user_id, organisatieId || undefined)
      setPilgrim(updatedPilgrimData)
      setEditData(updatedPilgrimData)
      setEditing(false)
    } catch (error: any) {
      console.error('Error updating pilgrim:', error)
      setError(error.message || 'Er is een fout opgetreden bij het opslaan')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    setEditData(pilgrim)
    setEditing(false)
  }

  const formatDate = (dateString: string) => {
    if (!dateString) return '-'
    const date = new Date(dateString)
    return date.toLocaleDateString('nl-NL')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PilgrimHeader currentPage="profiel" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg text-gray-600">Laden...</div>
          </div>
        </div>
      </div>
    )
  }

  if (!pilgrim) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PilgrimHeader currentPage="profiel" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900">Profiel niet gevonden</h1>
            <p className="text-gray-600 mt-2">Er is een fout opgetreden bij het laden van je profiel.</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <PilgrimHeader currentPage="profiel" />
      
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="mb-8 flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-yellow-400">Mijn profiel</h1>
            <p className="text-lg text-gray-600 mt-2">Bewerk je persoonlijke gegevens</p>
          </div>
          {!editing && (
            <button
              onClick={() => setEditing(true)}
              className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Bewerken
            </button>
          )}
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        <div className="space-y-6">
          {/* Personal Information */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Persoonsgegevens</h2>
            
            {editing ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Voornaam</label>
                  <input
                    type="text"
                    value={editData.voornaam || ''}
                    onChange={(e) => setEditData({...editData, voornaam: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Achternaam</label>
                  <input
                    type="text"
                    value={editData.achternaam || ''}
                    onChange={(e) => setEditData({...editData, achternaam: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Geboortedatum</label>
                  <input
                    type="date"
                    value={editData.geboortedatum || ''}
                    onChange={(e) => setEditData({...editData, geboortedatum: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nationaliteit</label>
                  <input
                    type="text"
                    value={editData.nationaliteit || ''}
                    onChange={(e) => setEditData({...editData, nationaliteit: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Geslacht</label>
                  <select
                    value={editData.geslacht || ''}
                    onChange={(e) => setEditData({...editData, geslacht: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="Man">Man</option>
                    <option value="Vrouw">Vrouw</option>
                    <option value="Anders">Anders</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Voorkeurstaal</label>
                  <select
                    value={editData.voorkeurstaal || ''}
                    onChange={(e) => setEditData({...editData, voorkeurstaal: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="Nederlands">Nederlands</option>
                    <option value="Arabisch (darija)">Arabisch (darija)</option>
                    <option value="Arabisch(فصحى)">Arabisch(فصحى)</option>
                    <option value="Engels">Engels</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-500">Voornaam</p>
                  <p className="text-sm text-gray-900">{pilgrim.voornaam}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Achternaam</p>
                  <p className="text-sm text-gray-900">{pilgrim.achternaam}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Geboortedatum</p>
                  <p className="text-sm text-gray-900">{formatDate(pilgrim.geboortedatum)}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Nationaliteit</p>
                  <p className="text-sm text-gray-900">{pilgrim.nationaliteit}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Geslacht</p>
                  <p className="text-sm text-gray-900">{pilgrim.geslacht}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Voorkeurstaal</p>
                  <p className="text-sm text-gray-900">{pilgrim.voorkeurstaal}</p>
                </div>
              </div>
            )}
          </div>

          {/* Contact Information */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Contactgegevens</h2>
            
            {editing ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres</label>
                  <input
                    type="email"
                    value={pilgrim.email || ''}
                    disabled
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed"
                    title="E-mail adres kan niet gewijzigd worden"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                  <input
                    type="tel"
                    value={editData.mobiel || ''}
                    onChange={(e) => setEditData({...editData, mobiel: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Adres</label>
                  <input
                    type="text"
                    value={editData.adres || ''}
                    onChange={(e) => setEditData({...editData, adres: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Postcode</label>
                  <input
                    type="text"
                    value={editData.postcode || ''}
                    onChange={(e) => setEditData({...editData, postcode: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Woonplaats</label>
                  <input
                    type="text"
                    value={editData.woonplaats || ''}
                    onChange={(e) => setEditData({...editData, woonplaats: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-500">E-mail adres</p>
                  <p className="text-sm text-gray-900">{pilgrim.email}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Mobiel</p>
                  <p className="text-sm text-gray-900">{pilgrim.mobiel}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Adres</p>
                  <p className="text-sm text-gray-900">{pilgrim.adres}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Postcode</p>
                  <p className="text-sm text-gray-900">{pilgrim.postcode}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Woonplaats</p>
                  <p className="text-sm text-gray-900">{pilgrim.woonplaats}</p>
                </div>
              </div>
            )}
          </div>

          {/* Travel Documents */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Reis- en documentinformatie</h2>
            
            {editing ? (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Paspoortnummer</label>
                  <input
                    type="text"
                    value={editData.paspoortnummer || ''}
                    onChange={(e) => setEditData({...editData, paspoortnummer: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Vervaldatum paspoort</label>
                  <input
                    type="date"
                    value={editData.paspoort_vervaldatum || ''}
                    onChange={(e) => setEditData({...editData, paspoort_vervaldatum: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Visum status</label>
                  <select
                    value={editData.visum_status || ''}
                    onChange={(e) => setEditData({...editData, visum_status: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="Geldig">Geldig</option>
                    <option value="Verlopen">Verlopen</option>
                    <option value="Aangevraagd">Aangevraagd</option>
                    <option value="Nog aanvragen">Nog aanvragen</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Vervaldatum visum</label>
                  <input
                    type="date"
                    value={editData.visum_vervaldatum || ''}
                    onChange={(e) => setEditData({...editData, visum_vervaldatum: e.target.value})}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-500">Paspoortnummer</p>
                  <p className="text-sm text-gray-900">{pilgrim.paspoortnummer}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Vervaldatum paspoort</p>
                  <p className="text-sm text-gray-900">{formatDate(pilgrim.paspoort_vervaldatum)}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Visum status</p>
                  <p className="text-sm text-gray-900">{pilgrim.visum_status}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-500">Vervaldatum visum</p>
                  <p className="text-sm text-gray-900">{pilgrim.visum_vervaldatum ? formatDate(pilgrim.visum_vervaldatum) : '-'}</p>
                </div>
              </div>
            )}
          </div>

          {/* Form Actions */}
          {editing && (
            <div className="flex justify-end space-x-4">
              <button
                onClick={handleCancel}
                className="px-6 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-medium"
              >
                Annuleren
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-6 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors font-medium disabled:opacity-50"
              >
                {saving ? 'Opslaan...' : 'Opslaan'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
