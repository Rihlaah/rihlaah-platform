"use client"

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { guideService, userService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import type { Guide, GuideFormData } from '@/lib/types'

export default function GuideProfilePage() {
  const router = useRouter()
  const params = useParams()
  const guideId = params.guideId as string
  
  const [user, setUser] = useState<any>(null)
  const [guide, setGuide] = useState<Guide | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState<GuideFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief'
  })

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
        
        // Load guide data
        const guideData = await guideService.getById(guideId)
        
        // Security check: ensure the guide belongs to the user's organization
        if (guideData.organisatie_id !== userData.organisatie_id) {
          setError('Je hebt geen toegang tot deze begeleider')
          return
        }
        
        setGuide(guideData)
        setFormData({
          voornaam: guideData.voornaam,
          achternaam: guideData.achternaam,
          email: guideData.email,
          mobiel: guideData.mobiel || '',
          status: guideData.status
        })
        
      } catch (error) {
        console.error('Error loading guide data:', error)
        setError('Er is een fout opgetreden bij het laden van de begeleider gegevens')
      } finally {
        setLoading(false)
      }
    }
    
    if (guideId) {
      loadData()
    }
  }, [guideId, router])

  const handleInputChange = (field: keyof GuideFormData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSave = async () => {
    if (!guide) return
    
    try {
      setSaving(true)
      setError(null)
      
      // Update guide
      const updatedGuide = await guideService.update(guide.id, formData)
      setGuide(updatedGuide)
      
      // Redirect back to begeleiders page
      router.push('/dashboard/organisator/begeleiders')
      
    } catch (error) {
      console.error('Error saving guide:', error)
      setError('Er is een fout opgetreden bij het opslaan van de begeleider')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!guide) return
    
    if (!confirm('Weet je zeker dat je deze begeleider wilt verwijderen?')) {
      return
    }
    
    try {
      setSaving(true)
      setError(null)
      
      // Delete guide
      await guideService.delete(guide.id)
      
      // Redirect back to begeleiders page
      router.push('/dashboard/organisator/begeleiders')
      
    } catch (error) {
      console.error('Error deleting guide:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de begeleider')
    } finally {
      setSaving(false)
    }
  }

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

  if (error || !guide) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="begeleiders" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-gray-900 mb-4">Fout</h1>
              <p className="text-gray-600 mb-6">{error || 'Begeleider niet gevonden'}</p>
              <button
                onClick={() => router.push('/dashboard/organisator/begeleiders')}
                className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
              >
                Terug naar Begeleiders
              </button>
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
        <h1 className="text-3xl font-bold text-yellow-400 mb-8">
          {guide.voornaam} {guide.achternaam}
        </h1>
        
        {/* Main Content Card */}
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            {/* Error Message */}
            {error && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-red-600">{error}</p>
              </div>
            )}

            {/* Guide Form */}
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Voornaam</label>
                  <input
                    type="text"
                    value={formData.voornaam}
                    onChange={(e) => handleInputChange('voornaam', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Achternaam</label>
                  <input
                    type="text"
                    value={formData.achternaam}
                    onChange={(e) => handleInputChange('achternaam', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">E-mail adres</label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => handleInputChange('email', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-between pt-6 border-t border-gray-200">
                <button
                  onClick={handleDelete}
                  disabled={saving}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? 'Verwijderen...' : 'Verwijderen'}
                </button>
                
                <div className="flex space-x-3">
                  <button
                    onClick={() => router.push('/dashboard/organisator/begeleiders')}
                    className="px-4 py-2 text-gray-600 hover:text-gray-800 transition-colors"
                  >
                    Annuleren
                  </button>
                  <button
                    onClick={handleSave}
                    disabled={saving || !formData.voornaam || !formData.achternaam || !formData.email}
                    className="px-4 py-2 bg-yellow-400 text-gray-800 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {saving ? 'Opslaan...' : 'Opslaan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
