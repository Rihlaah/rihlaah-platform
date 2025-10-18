"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { guideService, userService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import type { Guide, GuideFormData } from '@/lib/types'

export default function BegeleidersPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [showAddGuide, setShowAddGuide] = useState(false)
  const [newGuideData, setNewGuideData] = useState<GuideFormData>({
    // Basis gegevens
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
    
    // Persoonsgegevens
    geboortedatum: '',
    nationaliteit: '',
    geslacht: '',
    voorkeurstaal: 'Nederlands',
    
    // Contactgegevens
    adres: '',
    postcode: '',
    woonplaats: '',
    
    // Noodcontact
    noodcontact_relatie: '',
    noodcontact_naam: '',
    noodcontact_mobiel: '',
    
    // Reis- en documentinformatie
    paspoortnummer: '',
    paspoort_vervaldatum: '',
    visum_status: '',
    visum_vervaldatum: '',
    
    // Medische en bijzondere behoeften
    medische_aandoeningen: '',
    mobiliteitsbehoeften: ''
  })
  const [addingGuide, setAddingGuide] = useState(false)
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null)
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null)

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        
        // Get current user
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }
        
        setUser(user)
        
        // Get user data to find organisatie_id
        const userData = await userService.getById(user.id)
        if (!userData || !userData.organisatie_id) {
          setError('Geen organisatie gevonden voor deze gebruiker')
          return
        }
        
        // Load guides for this organization
        const guidesData = await guideService.getByOrganisatieId(userData.organisatie_id)
        setGuides(guidesData)
        
      } catch (error) {
        console.error('Error loading data:', error)
        setError('Er is een fout opgetreden bij het laden van de gegevens')
      } finally {
        setLoading(false)
      }
    }
    
    loadData()
  }, [router])

  const handleAddGuide = async () => {
    if (!user) return
    
    if (!profilePhoto) {
      setError('Profielfoto is verplicht.')
      return
    }
    
    try {
      setAddingGuide(true)
      setError(null)
      
      // Get user data to find organisatie_id
      const userData = await userService.getById(user.id)
      if (!userData || !userData.organisatie_id) {
        setError('Geen organisatie gevonden voor deze gebruiker')
        return
      }
      
      // Create auth user first
      const response = await fetch('/api/auth/create-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ 
          email: newGuideData.email, 
          password: 'TempPassword123!' 
        })
      })

      const result = await response.json()

      if (!response.ok) {
        console.error('Error creating auth user:', result.error)
        throw new Error(result.error || 'Failed to create auth user')
      }

      if (!result.userId) {
        throw new Error('No user ID returned from auth user creation')
      }

      console.log('Auth user created for guide:', result.userId)
      
      // Create new guide with auth user ID
      const guideResult = await guideService.createWithUser(
        userData.organisatie_id,
        newGuideData,
        result.userId,
        userData.id
      )

      const newGuide = guideResult.guide

      // Upload profile photo
      if (profilePhoto) {
        const formData = new FormData()
        formData.append('file', profilePhoto)
        formData.append('guideId', newGuide.id)

        const uploadResponse = await fetch('/api/upload/profile-photo', {
          method: 'POST',
          body: formData
        })

        if (!uploadResponse.ok) {
          const errorData = await uploadResponse.json()
          console.error('Upload failed:', errorData)
          throw new Error(errorData.error || 'Fout bij het uploaden van de profielfoto')
        }

        const uploadData = await uploadResponse.json()
        console.log('Photo uploaded successfully:', uploadData.url)
      }
      
      // Reload guides from database to get updated data including photo URL
      const updatedGuides = await guideService.getByOrganisatieId(userData.organisatie_id)
      setGuides(updatedGuides)
      
      // Reset form
      setNewGuideData({
        // Basis gegevens
        voornaam: '',
        achternaam: '',
        email: '',
        mobiel: '',
        status: 'actief',
        
        // Persoonsgegevens
        geboortedatum: '',
        nationaliteit: '',
        geslacht: '',
        voorkeurstaal: 'Nederlands',
        
        // Contactgegevens
        adres: '',
        postcode: '',
        woonplaats: '',
        
        // Noodcontact
        noodcontact_relatie: '',
        noodcontact_naam: '',
        noodcontact_mobiel: '',
        
        // Reis- en documentinformatie
        paspoortnummer: '',
        paspoort_vervaldatum: '',
        visum_status: '',
        visum_vervaldatum: '',
        
        // Medische en bijzondere behoeften
        medische_aandoeningen: '',
        mobiliteitsbehoeften: ''
      })
      
      // Reset photo
      setProfilePhoto(null)
      setProfilePhotoPreview(null)
      setShowAddGuide(false)
      
    } catch (error) {
      console.error('Error adding guide:', error)
      setError(error instanceof Error ? error.message : 'Er is een fout opgetreden bij het toevoegen van de begeleider')
    } finally {
      setAddingGuide(false)
    }
  }

  const handleEditGuide = (guideId: string) => {
    router.push(`/dashboard/organisator/begeleiders/${guideId}`)
  }

  const handleNewGuideInputChange = (field: keyof GuideFormData, value: string) => {
    setNewGuideData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleProfilePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      // Validate file type
      const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']
      if (!allowedTypes.includes(file.type)) {
        setError('Alleen JPEG, PNG en WebP bestanden zijn toegestaan')
        return
      }

      // Validate file size (max 5MB)
      const maxSize = 5 * 1024 * 1024 // 5MB
      if (file.size > maxSize) {
        setError('Bestand is te groot. Maximum grootte is 5MB')
        return
      }

      setProfilePhoto(file)
      
      // Create preview
      const reader = new FileReader()
      reader.onload = (e) => {
        setProfilePhotoPreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
      setError(null)
    }
  }

  const filteredGuides = guides.filter(guide => {
    const searchLower = searchTerm.toLowerCase()
    return (
      guide.voornaam.toLowerCase().includes(searchLower) ||
      guide.achternaam.toLowerCase().includes(searchLower) ||
      guide.email.toLowerCase().includes(searchLower) ||
      guide.mobiel?.toLowerCase().includes(searchLower)
    )
  })

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
            <div className="bg-white rounded-lg shadow p-6">
              <div className="h-64 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="begeleiders" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title */}
        <h1 className="text-3xl font-bold text-yellow-400 mb-8">Begeleiders</h1>
        
        {/* Main Content Card */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            {/* Search and Add Button */}
            <div className="flex justify-between items-center mb-6">
              <div className="flex-1 max-w-md">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Zoeken"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                  </div>
                </div>
              </div>
              
              <button
                onClick={() => setShowAddGuide(true)}
                className="ml-4 bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
              >
                Toevoegen
              </button>
            </div>

            {/* Error Message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {/* Add Guide Form */}
            {showAddGuide && (
              <div className="mb-6 p-6 bg-gray-50 rounded-lg border">
                <h3 className="text-lg font-semibold text-gray-800 mb-6">Nieuwe begeleider toevoegen</h3>
                
                {/* Profielfoto */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Profielfoto *</h4>
                  <div className="flex items-center space-x-4">
                    <div className="flex-shrink-0">
                      {profilePhotoPreview ? (
                        <img
                          src={profilePhotoPreview}
                          alt="Profielfoto preview"
                          className="h-20 w-20 rounded-full object-cover border-2 border-gray-300"
                        />
                      ) : (
                        <div className="h-20 w-20 rounded-full bg-gray-200 border-2 border-gray-300 flex items-center justify-center">
                          <svg className="h-8 w-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Basis gegevens</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Voornaam *</label>
                      <input
                        type="text"
                        value={newGuideData.voornaam}
                        onChange={(e) => handleNewGuideInputChange('voornaam', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Achternaam *</label>
                      <input
                        type="text"
                        value={newGuideData.achternaam}
                        onChange={(e) => handleNewGuideInputChange('achternaam', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres *</label>
                      <input
                        type="email"
                        value={newGuideData.email}
                        onChange={(e) => handleNewGuideInputChange('email', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel *</label>
                      <input
                        type="tel"
                        value={newGuideData.mobiel}
                        onChange={(e) => handleNewGuideInputChange('mobiel', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Status *</label>
                      <select
                        value={newGuideData.status}
                        onChange={(e) => handleNewGuideInputChange('status', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        required
                      >
                        <option value="actief">Actief</option>
                        <option value="inactief">Inactief</option>
                        <option value="pending">Pending</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Persoonsgegevens */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Persoonsgegevens</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Geboortedatum</label>
                      <input
                        type="date"
                        value={newGuideData.geboortedatum}
                        onChange={(e) => handleNewGuideInputChange('geboortedatum', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Nationaliteit</label>
                      <input
                        type="text"
                        value={newGuideData.nationaliteit}
                        onChange={(e) => handleNewGuideInputChange('nationaliteit', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Geslacht</label>
                      <select
                        value={newGuideData.geslacht}
                        onChange={(e) => handleNewGuideInputChange('geslacht', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer geslacht</option>
                        <option value="man">Man</option>
                        <option value="vrouw">Vrouw</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Voorkeurstaal</label>
                      <select
                        value={newGuideData.voorkeurstaal}
                        onChange={(e) => handleNewGuideInputChange('voorkeurstaal', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer voorkeurstaal</option>
                        <option value="Nederlands">Nederlands</option>
                        <option value="Arabisch (darija)">Arabisch (darija)</option>
                        <option value="Arabisch(فصحى)">Arabisch(فصحى)</option>
                        <option value="Engels">Engels</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Contactgegevens */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Contactgegevens</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-1">Adres</label>
                      <input
                        type="text"
                        value={newGuideData.adres}
                        onChange={(e) => handleNewGuideInputChange('adres', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Postcode</label>
                      <input
                        type="text"
                        value={newGuideData.postcode}
                        onChange={(e) => handleNewGuideInputChange('postcode', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Woonplaats</label>
                      <input
                        type="text"
                        value={newGuideData.woonplaats}
                        onChange={(e) => handleNewGuideInputChange('woonplaats', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>

                {/* Noodcontact */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Noodcontact</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Relatie</label>
                      <select
                        value={newGuideData.noodcontact_relatie}
                        onChange={(e) => handleNewGuideInputChange('noodcontact_relatie', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer relatie</option>
                        <option value="Partner">Partner</option>
                        <option value="Ouder">Ouder</option>
                        <option value="Kind">Kind</option>
                        <option value="Broer/Zus">Broer/Zus</option>
                        <option value="Vriend/Vriendin">Vriend/Vriendin</option>
                        <option value="Anders">Anders</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Volledige naam</label>
                      <input
                        type="text"
                        value={newGuideData.noodcontact_naam}
                        onChange={(e) => handleNewGuideInputChange('noodcontact_naam', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                      <input
                        type="tel"
                        value={newGuideData.noodcontact_mobiel}
                        onChange={(e) => handleNewGuideInputChange('noodcontact_mobiel', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>

                {/* Reis- en documentinformatie */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Reis- en documentinformatie</h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Paspoortnummer</label>
                      <input
                        type="text"
                        value={newGuideData.paspoortnummer}
                        onChange={(e) => handleNewGuideInputChange('paspoortnummer', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Vervaldatum paspoort</label>
                      <input
                        type="date"
                        value={newGuideData.paspoort_vervaldatum}
                        onChange={(e) => handleNewGuideInputChange('paspoort_vervaldatum', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Visum status</label>
                      <select
                        value={newGuideData.visum_status}
                        onChange={(e) => handleNewGuideInputChange('visum_status', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      >
                        <option value="">Selecteer status</option>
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
                        value={newGuideData.visum_vervaldatum}
                        onChange={(e) => handleNewGuideInputChange('visum_vervaldatum', e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                      />
                    </div>
                  </div>
                </div>

                {/* Medische en bijzondere behoeften */}
                <div className="mb-6">
                  <h4 className="text-md font-semibold text-gray-700 mb-3">Medische en bijzondere behoeften</h4>
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Medische aandoeningen</label>
                      <textarea
                        value={newGuideData.medische_aandoeningen}
                        onChange={(e) => handleNewGuideInputChange('medische_aandoeningen', e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                        placeholder="Vermeld relevante medische informatie..."
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Mobiliteitsbehoeften</label>
                      <div className="flex items-center">
                        <input
                          type="checkbox"
                          id="rolstoelgebruik-new"
                          checked={newGuideData.mobiliteitsbehoeften === 'rolstoelgebruik'}
                          onChange={(e) => handleNewGuideInputChange('mobiliteitsbehoeften', e.target.checked ? 'rolstoelgebruik' : '')}
                          className="h-4 w-4 text-yellow-400 focus:ring-yellow-400 border-gray-300 rounded"
                        />
                        <label htmlFor="rolstoelgebruik-new" className="ml-2 text-sm text-gray-700">
                          Rolstoelgebruik
                        </label>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end space-x-3 mt-6">
                  <button
                    onClick={() => setShowAddGuide(false)}
                    className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
                  >
                    Annuleren
                  </button>
                  <button
                    onClick={handleAddGuide}
                    disabled={addingGuide || !newGuideData.voornaam || !newGuideData.achternaam || !newGuideData.email || !profilePhoto}
                    className="px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {addingGuide ? 'Toevoegen...' : 'Toevoegen'}
                  </button>
                </div>
              </div>
            )}

            {/* Guides Table */}
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider w-16">
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider w-32">
                      Voornaam
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      Achternaam
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      E-mail adres
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      Mobiel
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                      Groep
                    </th>
                    <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider w-20">
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {filteredGuides.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-4 text-center text-gray-500">
                        {searchTerm ? 'Geen begeleiders gevonden die overeenkomen met de zoekterm' : 'Geen begeleiders gevonden'}
                      </td>
                    </tr>
                  ) : (
                    filteredGuides.map((guide) => (
                      <tr key={guide.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap w-16 text-center">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden mx-auto">
                            {guide.profielfoto_url ? (
                              <img
                                src={guide.profielfoto_url}
                                alt={`${guide.voornaam} ${guide.achternaam}`}
                                className="w-full h-full object-cover"
                                onError={(e) => {
                                  // Hide the image and show fallback
                                  e.currentTarget.style.display = 'none'
                                  const fallback = e.currentTarget.nextElementSibling as HTMLElement
                                  if (fallback) fallback.style.display = 'flex'
                                }}
                              />
                            ) : null}
                            <div 
                              className={`w-full h-full bg-gray-300 flex items-center justify-center ${guide.profielfoto_url ? 'hidden' : ''}`}
                              style={{ display: guide.profielfoto_url ? 'none' : 'flex' }}
                            >
                              <span className="text-xs font-medium text-gray-600">
                                {guide.voornaam.charAt(0).toUpperCase()}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-center w-32">
                          <div className="text-base font-medium text-gray-900">{guide.voornaam}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                          {guide.achternaam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                          {guide.email}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                          {guide.mobiel || '-'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-base text-gray-900 text-center">
                          {guide.groep_id ? 'Gekoppeld aan groep' : 'Niet gekoppeld aan een actieve reisgroep'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-center w-20">
                          <button
                            onClick={() => handleEditGuide(guide.id)}
                            className="text-yellow-400 hover:text-yellow-500 transition-colors"
                          >
                            <img 
                              src="/Arrow_icon.png" 
                              alt="Navigate" 
                              className="w-[40px] h-[40px]"
                            />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
