'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, guideService } from '@/lib/database'
import type { Guide } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

export default function NieuweBegeleiderPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null)
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    // Personal information
    voornaam: '',
    achternaam: '',
    geboortedatum: '',
    nationaliteit: '',
    geslacht: '',
    voorkeurstaal: 'Nederlands',
    profielfoto_url: '',
    
    // Contact information
    email: '',
    mobiel: '',
    adres: '',
    postcode: '',
    woonplaats: '',
    
    // Emergency contact
    noodcontact_relatie: '',
    noodcontact_naam: '',
    noodcontact_mobiel: '',
    
    // Travel documents
    paspoortnummer: '',
    paspoort_vervaldatum: '',
    visum_status: '',
    visum_vervaldatum: '',
    
    // Medical and special needs
    medische_aandoeningen: '',
    mobiliteitsbehoeften: '',
    
    // Status
    status: 'actief'
  })

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        setUser(authUser)
        
        // Get user data to find organisatie_id
        const userData = await userService.getById(authUser.id)
        if (!userData || !userData.organisatie_id) {
          setError('Geen organisatie gevonden voor deze gebruiker')
          return
        }
        
      } catch (error) {
        console.error('Error loading user data:', error)
        setError('Er is een fout opgetreden bij het laden van de gebruikersgegevens')
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setProfilePhoto(file)
      const reader = new FileReader()
      reader.onload = (e) => {
        setProfilePhotoPreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!formData.voornaam || !formData.achternaam || !formData.email) {
      setError('Voornaam, achternaam en e-mail zijn verplicht')
      return
    }

    try {
      setSaving(true)
      setError(null)

      // Create guide in database
      const { data, error } = await supabase
        .from('guides')
        .insert({
          voornaam: formData.voornaam,
          achternaam: formData.achternaam,
          email: formData.email,
          mobiel: formData.mobiel,
          status: formData.status,
          geboortedatum: formData.geboortedatum || null,
          nationaliteit: formData.nationaliteit || null,
          geslacht: formData.geslacht || null,
          voorkeurstaal: formData.voorkeurstaal || 'Nederlands',
          adres: formData.adres || null,
          postcode: formData.postcode || null,
          woonplaats: formData.woonplaats || null,
          noodcontact_relatie: formData.noodcontact_relatie || null,
          noodcontact_naam: formData.noodcontact_naam || null,
          noodcontact_mobiel: formData.noodcontact_mobiel || null,
          paspoortnummer: formData.paspoortnummer || null,
          paspoort_vervaldatum: formData.paspoort_vervaldatum || null,
          visum_status: formData.visum_status || null,
          visum_vervaldatum: formData.visum_vervaldatum || null,
          medische_aandoeningen: formData.medische_aandoeningen || null,
          mobiliteitsbehoeften: formData.mobiliteitsbehoeften || null,
          organisatie_id: user.organisatie_id
        })
        .select()
        .single()

      if (error) throw error

      // Upload profile photo if provided
      if (profilePhoto && data.id) {
        const formDataUpload = new FormData()
        formDataUpload.append('file', profilePhoto)
        formDataUpload.append('guideId', data.id)

        const uploadResponse = await fetch('/api/upload/profile-photo', {
          method: 'POST',
          body: formDataUpload
        })

        if (!uploadResponse.ok) {
          console.error('Error uploading profile photo')
          // Continue even if photo upload fails
        }
      }

      // Redirect to guides list
      router.push('/dashboard/organisator/begeleiders')

    } catch (error) {
      console.error('Error creating guide:', error)
      setError('Er is een fout opgetreden bij het aanmaken van de begeleider')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="flex justify-center items-center h-64">
            <div className="text-lg text-gray-600">Laden...</div>
          </div>
        </div>
      </div>
    )
  }

  if (error && !user) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-600">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="begeleiders" />
      
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-yellow-600">Nieuwe begeleider toevoegen</h1>
          <p className="mt-2 text-gray-600">Voeg een nieuwe begeleider toe aan je organisatie</p>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-600">{error}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Profielfoto */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Profielfoto</h2>
            <div className="flex items-center space-x-6">
              <div className="flex-shrink-0">
                {profilePhotoPreview ? (
                  <img
                    src={profilePhotoPreview}
                    alt="Profielfoto preview"
                    className="h-24 w-24 rounded-full object-cover border-2 border-gray-300"
                  />
                ) : (
                  <div className="h-24 w-24 rounded-full bg-gray-200 border-2 border-gray-300 flex items-center justify-center">
                    <svg className="h-10 w-10 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                )}
              </div>
              <div className="flex-1">
                <input
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleProfilePhotoChange}
                  className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-yellow-400 file:text-gray-800 hover:file:bg-yellow-500"
                />
                <p className="text-xs text-gray-500 mt-1">
                  JPEG, PNG of WebP. Maximaal 5MB.
                </p>
              </div>
            </div>
          </div>

          {/* Basis gegevens */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Basis gegevens</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Voornaam *</label>
                <input
                  type="text"
                  value={formData.voornaam}
                  onChange={(e) => handleInputChange('voornaam', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Achternaam *</label>
                <input
                  type="text"
                  value={formData.achternaam}
                  onChange={(e) => handleInputChange('achternaam', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">E-mail *</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  required
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mobiel</label>
                <input
                  type="tel"
                  value={formData.mobiel}
                  onChange={(e) => handleInputChange('mobiel', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Geboortedatum</label>
                <input
                  type="date"
                  value={formData.geboortedatum}
                  onChange={(e) => handleInputChange('geboortedatum', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Nationaliteit</label>
                <input
                  type="text"
                  value={formData.nationaliteit}
                  onChange={(e) => handleInputChange('nationaliteit', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Geslacht</label>
                <select
                  value={formData.geslacht}
                  onChange={(e) => handleInputChange('geslacht', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                >
                  <option value="">Selecteer geslacht</option>
                  <option value="man">Man</option>
                  <option value="vrouw">Vrouw</option>
                  <option value="anders">Anders</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Voorkeurstaal</label>
                <select
                  value={formData.voorkeurstaal}
                  onChange={(e) => handleInputChange('voorkeurstaal', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                >
                  <option value="Nederlands">Nederlands</option>
                  <option value="Engels">Engels</option>
                  <option value="Arabisch">Arabisch</option>
                  <option value="Frans">Frans</option>
                  <option value="Duits">Duits</option>
                </select>
              </div>
            </div>
          </div>

          {/* Contactgegevens */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Contactgegevens</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Adres</label>
                <input
                  type="text"
                  value={formData.adres}
                  onChange={(e) => handleInputChange('adres', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Postcode</label>
                <input
                  type="text"
                  value={formData.postcode}
                  onChange={(e) => handleInputChange('postcode', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Woonplaats</label>
                <input
                  type="text"
                  value={formData.woonplaats}
                  onChange={(e) => handleInputChange('woonplaats', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Noodcontact */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Noodcontact</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Relatie</label>
                <input
                  type="text"
                  value={formData.noodcontact_relatie}
                  onChange={(e) => handleInputChange('noodcontact_relatie', e.target.value)}
                  placeholder="bijv. Partner, Ouder, Kind"
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Naam</label>
                <input
                  type="text"
                  value={formData.noodcontact_naam}
                  onChange={(e) => handleInputChange('noodcontact_naam', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mobiel</label>
                <input
                  type="tel"
                  value={formData.noodcontact_mobiel}
                  onChange={(e) => handleInputChange('noodcontact_mobiel', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Documenten */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Documenten</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Paspoortnummer</label>
                <input
                  type="text"
                  value={formData.paspoortnummer}
                  onChange={(e) => handleInputChange('paspoortnummer', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Paspoort vervaldatum</label>
                <input
                  type="date"
                  value={formData.paspoort_vervaldatum}
                  onChange={(e) => handleInputChange('paspoort_vervaldatum', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Visum status</label>
                <select
                  value={formData.visum_status}
                  onChange={(e) => handleInputChange('visum_status', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                >
                  <option value="">Selecteer status</option>
                  <option value="niet_vereist">Niet vereist</option>
                  <option value="aangevraagd">Aangevraagd</option>
                  <option value="goedgekeurd">Goedgekeurd</option>
                  <option value="afgewezen">Afgewezen</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Visum vervaldatum</label>
                <input
                  type="date"
                  value={formData.visum_vervaldatum}
                  onChange={(e) => handleInputChange('visum_vervaldatum', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Medische informatie */}
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Medische informatie</h2>
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Medische aandoeningen</label>
                <textarea
                  value={formData.medische_aandoeningen}
                  onChange={(e) => handleInputChange('medische_aandoeningen', e.target.value)}
                  rows={4}
                  placeholder="Beschrijf eventuele medische aandoeningen..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mobiliteitsbehoeften</label>
                <textarea
                  value={formData.mobiliteitsbehoeften}
                  onChange={(e) => handleInputChange('mobiliteitsbehoeften', e.target.value)}
                  rows={4}
                  placeholder="Beschrijf eventuele mobiliteitsbehoeften..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
            </div>
          </div>

          {/* Form Actions */}
          <div className="flex justify-end space-x-4">
            <button
              type="button"
              onClick={() => router.push('/dashboard/organisator/begeleiders')}
              className="px-6 py-2 text-gray-600 hover:text-gray-800 transition-colors"
            >
              Annuleren
            </button>
            <button
              type="submit"
              disabled={saving || !formData.voornaam || !formData.achternaam || !formData.email}
              className="px-6 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              {saving ? 'Bezig met opslaan...' : 'Begeleider toevoegen'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
