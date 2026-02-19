"use client"

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import PageContainer from '@/components/ui/PageContainer'
import PageTitle from '@/components/ui/PageTitle'
import SectionTitle from '@/components/ui/SectionTitle'
import { userService, organisatorService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import type { UserWithOrganisatie, Organisator } from '@/lib/types'

export default function EditOrganisatorPage() {
  const router = useRouter()
  const params = useParams()
  const organisatorId = params.organisatorId as string

  const [user, setUser] = useState<UserWithOrganisatie | null>(null)
  const [organisator, setOrganisator] = useState<Organisator | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [formData, setFormData] = useState({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief' as 'actief' | 'inactief' | 'pending'
  })

  useEffect(() => {
    loadData()
  }, [organisatorId])

  const loadData = async () => {
    try {
      setLoading(true)
      setError('')

      // Get current user
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (!authUser) {
        router.push('/login')
        return
      }

      // Get user data with organisation info
      const userData = await userService.getById(authUser.id)
      if (!userData) {
        setError('Gebruiker niet gevonden')
        return
      }

      setUser(userData)

      // Get organisator data
      const organisatorData = await organisatorService.getById(organisatorId)
      if (!organisatorData) {
        setError('Organisator niet gevonden')
        return
      }

      // Verify the organisator belongs to the user's organisation
      if (organisatorData.organisatie_id !== userData.organisatie_id) {
        setError('Je hebt geen toegang tot deze organisator')
        return
      }

      setOrganisator(organisatorData)
      setFormData({
        voornaam: organisatorData.voornaam,
        achternaam: organisatorData.achternaam,
        email: organisatorData.email,
        mobiel: organisatorData.mobiel,
        status: organisatorData.status as 'actief' | 'inactief' | 'pending'
      })

    } catch (error) {
      console.error('Error loading data:', error)
      setError('Er is een fout opgetreden bij het laden van de gegevens')
    } finally {
      setLoading(false)
    }
  }

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      setError('')
      setSuccess('')

      if (!organisator) return

      // Update the organisator
      await organisatorService.update(organisator.id, formData)

      setSuccess('Organisator succesvol bijgewerkt')
      
      // Redirect back to mijn organisatie page with cache busting
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now())

    } catch (error) {
      console.error('Error saving organisator:', error)
      
      // Extract specific error message if available
      let errorMessage = 'Er is een fout opgetreden bij het opslaan van de organisator'
      
      if (error instanceof Error) {
        errorMessage = error.message
      } else if (typeof error === 'string') {
        errorMessage = error
      } else if (error && typeof error === 'object' && 'message' in error) {
        errorMessage = (error as any).message
      }
      
      setError(errorMessage)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!organisator) return

    const confirmed = window.confirm(
      `Weet je zeker dat je ${organisator.voornaam} ${organisator.achternaam} wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.`
    )

    if (!confirmed) return

    try {
      setSaving(true)
      setError('')

      // Call API route to delete organisator (uses Supabase admin client)
      const response = await fetch(`/api/organisatoren/${organisator.id}`, {
        method: 'DELETE',
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to delete organisator')
      }

      const result = await response.json()
      console.log('Organisator deleted successfully:', result)
      
      setSuccess('Organisator succesvol verwijderd')
      
      // Redirect back to mijn organisatie page with cache busting
      router.push('/dashboard/organisator/mijn-organisatie?reload=' + Date.now())

    } catch (error) {
      console.error('Error deleting organisator:', error)
      setError('Er is een fout opgetreden bij het verwijderen van de organisator')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    router.push('/dashboard/organisator/mijn-organisatie')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <div className="max-w-4xl mx-auto px-4 py-8">
          <div className="bg-white rounded-lg shadow p-8">
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-1/3 mb-6"></div>
              <div className="space-y-4">
                <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                <div className="h-10 bg-gray-200 rounded"></div>
                <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                <div className="h-10 bg-gray-200 rounded"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error && !organisator) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader />
        <PageContainer className="max-w-4xl">
          <div className="bg-white rounded-lg shadow p-8">
            <div className="text-center">
              <PageTitle title="Fout" />
              <p className="text-red-600 mb-6">{error}</p>
              <button
                onClick={() => router.push('/dashboard/organisator/mijn-organisatie')}
                className="bg-yellow-400 text-gray-800 px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
              >
                Terug naar Mijn Organisatie
              </button>
            </div>
          </div>
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader />
      
      <PageContainer className="max-w-4xl">
        <PageTitle title="Organisator bewerken" className="mb-8" />
        
        <div className="bg-white rounded-lg shadow p-8">
          <SectionTitle title="Gegevens" className="mb-6" />
          
          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-600">{error}</p>
            </div>
          )}
          
          {success && (
            <div className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-green-600">{success}</p>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Voornaam
              </label>
              <input
                type="text"
                value={formData.voornaam}
                onChange={(e) => handleInputChange('voornaam', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                disabled={saving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Achternaam
              </label>
              <input
                type="text"
                value={formData.achternaam}
                onChange={(e) => handleInputChange('achternaam', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                disabled={saving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                E-mail adres
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={(e) => handleInputChange('email', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                disabled={saving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Mobiel
              </label>
              <input
                type="tel"
                value={formData.mobiel}
                onChange={(e) => handleInputChange('mobiel', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                disabled={saving}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status
              </label>
              <select
                value={formData.status}
                onChange={(e) => handleInputChange('status', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                disabled={saving}
              >
                <option value="actief">Actief</option>
                <option value="inactief">Inactief</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>

          <div className="flex justify-between items-center mt-8">
            <button
              onClick={handleDelete}
              disabled={saving}
              className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Verwijder
            </button>

            <div className="flex space-x-4">
              <button
                onClick={handleCancel}
                disabled={saving}
                className="bg-white text-yellow-400 border border-yellow-400 px-6 py-2 rounded-lg hover:bg-yellow-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Annuleer
              </button>
              
              <button
                onClick={handleSave}
                disabled={saving}
                className="bg-yellow-400 text-gray-800 px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Opslaan...' : 'Opslaan'}
              </button>
            </div>
          </div>
        </div>
        </PageContainer>
    </div>
  )
}
