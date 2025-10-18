'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import type { GuideFormData } from '@/lib/types'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'

interface Guide {
  id: string
  voornaam: string
  achternaam: string
  email: string
  mobiel: string
  profielfoto_url: string | null
  groep_id: string | null
}

export default function BegeleidersPage() {
  const [user, setUser] = useState<any>(null)
  const [guides, setGuides] = useState<Guide[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortField, setSortField] = useState<string | null>(null)
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc')
  const [showAddGuide, setShowAddGuide] = useState(false)
  const [addingGuide, setAddingGuide] = useState(false)
  const [newGuideData, setNewGuideData] = useState<GuideFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
    geboortedatum: '',
    nationaliteit: '',
    geslacht: '',
    voorkeurstaal: 'Nederlands',
    adres: '',
    postcode: '',
    woonplaats: '',
    noodcontact_relatie: '',
    noodcontact_naam: '',
    noodcontact_mobiel: '',
    paspoortnummer: '',
    paspoort_vervaldatum: '',
    visum_status: '',
    visum_vervaldatum: '',
    medische_aandoeningen: '',
    mobiliteitsbehoeften: ''
  })
  const [profilePhoto, setProfilePhoto] = useState<File | null>(null)
  const [profilePhotoPreview, setProfilePhotoPreview] = useState<string | null>(null)
  const router = useRouter()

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
      }
    }

    getUser()
  }, [router])

  useEffect(() => {
    if (user) {
      fetchGuides()
    }
  }, [user])

  const fetchGuides = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('guides')
        .select(`
          id,
          voornaam,
          achternaam,
          email,
          mobiel,
          profielfoto_url,
          groep_id
        `)
        .eq('organisatie_id', user.organisatie_id)

      if (error) throw error
      setGuides(data || [])
    } catch (error) {
      console.error('Error fetching guides:', error)
      setError('Er is een fout opgetreden bij het ophalen van de begeleiders.')
    } finally {
      setLoading(false)
    }
  }

  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDirection('asc')
    }
  }

  const filteredGuides = guides.filter(guide =>
    guide.voornaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guide.achternaam.toLowerCase().includes(searchTerm.toLowerCase()) ||
    guide.email.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const sortedGuides = [...filteredGuides].sort((a, b) => {
    let aValue: any, bValue: any

    switch (sortField) {
      case 'voornaam':
        aValue = a.voornaam.toLowerCase()
        bValue = b.voornaam.toLowerCase()
        break
      case 'achternaam':
        aValue = a.achternaam.toLowerCase()
        bValue = b.achternaam.toLowerCase()
        break
      case 'email':
        aValue = a.email.toLowerCase()
        bValue = b.email.toLowerCase()
        break
      default:
        return 0
    }

    if (aValue < bValue) return sortDirection === 'asc' ? -1 : 1
    if (aValue > bValue) return sortDirection === 'asc' ? 1 : -1
    return 0
  })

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
      setProfilePhoto(file)
      const reader = new FileReader()
      reader.onload = (e) => {
        setProfilePhotoPreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
    }
  }

  const handleAddGuide = async () => {
    try {
      setAddingGuide(true)
      setError(null)

      // Create guide in database
      const { data, error } = await supabase
        .from('guides')
        .insert({
          voornaam: newGuideData.voornaam,
          achternaam: newGuideData.achternaam,
          email: newGuideData.email,
          mobiel: newGuideData.mobiel,
          status: newGuideData.status,
          geboortedatum: newGuideData.geboortedatum || null,
          nationaliteit: newGuideData.nationaliteit || null,
          geslacht: newGuideData.geslacht || null,
          voorkeurstaal: newGuideData.voorkeurstaal || 'Nederlands',
          adres: newGuideData.adres || null,
          postcode: newGuideData.postcode || null,
          woonplaats: newGuideData.woonplaats || null,
          noodcontact_relatie: newGuideData.noodcontact_relatie || null,
          noodcontact_naam: newGuideData.noodcontact_naam || null,
          noodcontact_mobiel: newGuideData.noodcontact_mobiel || null,
          paspoortnummer: newGuideData.paspoortnummer || null,
          paspoort_vervaldatum: newGuideData.paspoort_vervaldatum || null,
          visum_status: newGuideData.visum_status || null,
          visum_vervaldatum: newGuideData.visum_vervaldatum || null,
          medische_aandoeningen: newGuideData.medische_aandoeningen || null,
          mobiliteitsbehoeften: newGuideData.mobiliteitsbehoeften || null,
          organisatie_id: user.organisatie_id
        })
        .select()
        .single()

      if (error) throw error

      // Upload profile photo if provided
      if (profilePhoto && data.id) {
        const formData = new FormData()
        formData.append('file', profilePhoto)
        formData.append('guideId', data.id)

        const uploadResponse = await fetch('/api/upload/profile-photo', {
          method: 'POST',
          body: formData
        })

        if (!uploadResponse.ok) {
          console.error('Error uploading profile photo')
          // Continue even if photo upload fails
        }
      }

      // Refresh guides list
      await fetchGuides()

      // Reset form
      setNewGuideData({
        voornaam: '',
        achternaam: '',
        email: '',
        mobiel: '',
        status: 'actief',
        geboortedatum: '',
        nationaliteit: '',
        geslacht: '',
        voorkeurstaal: 'Nederlands',
        adres: '',
        postcode: '',
        woonplaats: '',
        noodcontact_relatie: '',
        noodcontact_naam: '',
        noodcontact_mobiel: '',
        paspoortnummer: '',
        paspoort_vervaldatum: '',
        visum_status: '',
        visum_vervaldatum: '',
        medische_aandoeningen: '',
        mobiliteitsbehoeften: ''
      })
      setProfilePhoto(null)
      setProfilePhotoPreview(null)
      setShowAddGuide(false)

    } catch (error) {
      console.error('Error adding guide:', error)
      setError('Er is een fout opgetreden bij het toevoegen van de begeleider.')
    } finally {
      setAddingGuide(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
            <div className="h-10 bg-gray-200 rounded w-1/3 mb-6"></div>
            <div className="bg-white rounded-lg shadow">
              <div className="h-12 bg-gray-200 rounded-t-lg"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-100 border-b border-gray-200"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="begeleiders" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Begeleiders</h1>
          
          <div className="flex items-center space-x-4">
            {/* Search */}
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <svg className="h-5 w-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                placeholder="Zoeken"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 pl-10 pr-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              />
            </div>

            {/* New Guide Button */}
            <button
              onClick={() => setShowAddGuide(true)}
              className="bg-yellow-400 text-white px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Nieuwe begeleider toevoegen
            </button>
          </div>
        </div>

        {/* Guides Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('voornaam')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Voornaam</span>
                      {sortField === 'voornaam' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('achternaam')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>Achternaam</span>
                      {sortField === 'achternaam' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th 
                    className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:text-gray-700 select-none"
                    onClick={() => handleSort('email')}
                  >
                    <div className="flex items-center justify-center space-x-1">
                      <span>E-mail adres</span>
                      {sortField === 'email' && (
                        <span className="text-yellow-500">
                          {sortDirection === 'asc' ? '↑' : '↓'}
                        </span>
                      )}
                    </div>
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Mobiel
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                    Groep
                  </th>
                  <th className="px-6 py-3 text-center text-base font-medium text-gray-500 uppercase tracking-wider">
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {sortedGuides.map((guide) => (
                  <tr key={guide.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => handleEditGuide(guide.id)}>
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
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
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-gray-900 text-center">
                      {guide.voornaam}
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
                    <td className="px-6 py-4 whitespace-nowrap text-base font-medium text-center">
                      <button className="text-yellow-400 hover:text-yellow-500">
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

        {sortedGuides.length === 0 && (
          <div className="text-center py-12">
            <p className="text-gray-500 text-base">Geen begeleiders gevonden</p>
            {searchTerm && (
              <p className="text-gray-400 mt-2">Probeer een andere zoekterm</p>
            )}
          </div>
        )}

        {/* Add Guide Form */}
        {showAddGuide && (
          <div className="mt-6 p-6 bg-gray-50 rounded-lg border">
            <h3 className="text-lg font-semibold text-gray-800 mb-6">Nieuwe begeleider toevoegen</h3>
            
            {/* Profielfoto */}
            <div className="mb-6">
              <h4 className="text-md font-semibold text-gray-700 mb-3">Profielfoto</h4>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail *</label>
                  <input
                    type="email"
                    value={newGuideData.email}
                    onChange={(e) => handleNewGuideInputChange('email', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                  <input
                    type="tel"
                    value={newGuideData.mobiel}
                    onChange={(e) => handleNewGuideInputChange('mobiel', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>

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
                    <option value="anders">Anders</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Voorkeurstaal</label>
                  <select
                    value={newGuideData.voorkeurstaal}
                    onChange={(e) => handleNewGuideInputChange('voorkeurstaal', e.target.value)}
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
                  <input
                    type="text"
                    value={newGuideData.noodcontact_relatie}
                    onChange={(e) => handleNewGuideInputChange('noodcontact_relatie', e.target.value)}
                    placeholder="bijv. Partner, Ouder, Kind"
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Naam</label>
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

            {/* Documenten */}
            <div className="mb-6">
              <h4 className="text-md font-semibold text-gray-700 mb-3">Documenten</h4>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Paspoort vervaldatum</label>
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
                    <option value="niet_vereist">Niet vereist</option>
                    <option value="aangevraagd">Aangevraagd</option>
                    <option value="goedgekeurd">Goedgekeurd</option>
                    <option value="afgewezen">Afgewezen</option>
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Visum vervaldatum</label>
                  <input
                    type="date"
                    value={newGuideData.visum_vervaldatum}
                    onChange={(e) => handleNewGuideInputChange('visum_vervaldatum', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
              </div>
            </div>

            {/* Medische informatie */}
            <div className="mb-6">
              <h4 className="text-md font-semibold text-gray-700 mb-3">Medische informatie</h4>
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Medische aandoeningen</label>
                  <textarea
                    value={newGuideData.medische_aandoeningen}
                    onChange={(e) => handleNewGuideInputChange('medische_aandoeningen', e.target.value)}
                    rows={3}
                    placeholder="Beschrijf eventuele medische aandoeningen..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mobiliteitsbehoeften</label>
                  <textarea
                    value={newGuideData.mobiliteitsbehoeften}
                    onChange={(e) => handleNewGuideInputChange('mobiliteitsbehoeften', e.target.value)}
                    rows={3}
                    placeholder="Beschrijf eventuele mobiliteitsbehoeften..."
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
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
                disabled={addingGuide || !newGuideData.voornaam || !newGuideData.achternaam || !newGuideData.email}
                className="px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {addingGuide ? 'Toevoegen...' : 'Toevoegen'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}