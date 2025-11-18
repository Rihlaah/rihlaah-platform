'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import GuideHeader from '@/components/GuideHeader'
import { guideService, userService } from '@/lib/database'
import { getUserData } from '@/lib/authUtils'
import type { Guide } from '@/lib/types'

export default function GuideProfilePage() {
  const [guide, setGuide] = useState<Guide | null>(null)
  const [userStatus, setUserStatus] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    const loadGuideData = async () => {
      try {
        setLoading(true)
        
        // Get current user
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) {
          router.push('/login')
          return
        }

        // Get user data from public.users first (includes organisation info)
        const userData = await getUserData(user.id)
        if (!userData) {
          router.push('/login')
          return
        }
        
        setUserStatus(userData?.status || null)

        // Get guide data (use organisatie_id if available for multi-org support)
        const organisatieId = userData.organisatie_id
        const guideData = await guideService.getByAuthUserId(user.id, organisatieId || undefined)
        if (!guideData) {
          setError('Begeleider niet gevonden')
          return
        }

        setGuide(guideData)
      } catch (error) {
        console.error('Error loading guide data:', error)
        setError('Er is een fout opgetreden bij het laden van de gegevens')
      } finally {
        setLoading(false)
      }
    }

    loadGuideData()
  }, [router, supabase])

  const formatDate = (dateString: string) => {
    if (!dateString) return '-'
    return new Date(dateString).toLocaleDateString('nl-NL')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <GuideHeader />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
              <div className="bg-white p-6 rounded-lg shadow">
                <div className="h-4 bg-gray-200 rounded w-3/4 mb-4"></div>
                <div className="h-4 bg-gray-200 rounded w-1/2"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <GuideHeader />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <div className="flex">
                <div className="ml-3">
                  <h3 className="text-sm font-medium text-red-800">
                    Fout
                  </h3>
                  <div className="mt-2 text-sm text-red-700">
                    {error}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!guide) {
    return (
      <div className="min-h-screen bg-gray-50">
        <GuideHeader />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="text-center">
              <h1 className="text-2xl font-bold text-gray-900">Geen begeleider gegevens gevonden</h1>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <GuideHeader />
      <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Header */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">
              {guide.voornaam} {guide.achternaam}
            </h1>
            <p className="mt-2 text-gray-600">
              Mijn Profiel - Overzicht van persoonlijke gegevens
            </p>
          </div>

          {/* Profile Sections */}
          <div className="space-y-6">
            {/* Persoonsgegevens */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Persoonsgegevens</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Voornaam</label>
                    <p className="text-gray-900">{guide.voornaam || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Achternaam</label>
                    <p className="text-gray-900">{guide.achternaam || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">E-mail</label>
                    <p className="text-gray-900">{guide.email || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                    <p className="text-gray-900">{guide.mobiel || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Geslacht</label>
                    <p className="text-gray-900">{guide.geslacht ? guide.geslacht.charAt(0).toUpperCase() + guide.geslacht.slice(1) : '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Geboortedatum</label>
                    <p className="text-gray-900">{formatDate(guide.geboortedatum || '')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Nationaliteit</label>
                    <p className="text-gray-900">{guide.nationaliteit || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Voorkeurstaal</label>
                    <p className="text-gray-900">{guide.voorkeurstaal || '-'}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Adresgegevens */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Adresgegevens</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Adres</label>
                    <p className="text-gray-900">{guide.adres || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Postcode</label>
                    <p className="text-gray-900">{guide.postcode || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Woonplaats</label>
                    <p className="text-gray-900">{guide.woonplaats || '-'}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Noodcontact */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Noodcontact</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Relatie</label>
                    <p className="text-gray-900">{guide.noodcontact_relatie || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Naam</label>
                    <p className="text-gray-900">{guide.noodcontact_naam || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                    <p className="text-gray-900">{guide.noodcontact_mobiel || '-'}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Documentinformatie */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Documentinformatie</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Paspoortnummer</label>
                    <p className="text-gray-900">{guide.paspoortnummer || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Vervaldatum paspoort</label>
                    <p className="text-gray-900">{formatDate(guide.paspoort_vervaldatum || '')}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Visum status</label>
                    <p className="text-gray-900">{guide.visum_status || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Vervaldatum visum</label>
                    <p className="text-gray-900">{formatDate(guide.visum_vervaldatum || '')}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Medische en bijzondere behoeften */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Medische en bijzondere behoeften</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Medische aandoeningen</label>
                    <p className="text-gray-900">{guide.medische_aandoeningen || 'Geen'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Mobiliteitsbehoeften</label>
                    <p className="text-gray-900">
                      {guide.rolstoel ? 'Rolstoelgebruik' : 'Geen'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Account Informatie */}
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-gray-200">
                <h2 className="text-lg font-medium text-gray-900">Account Informatie</h2>
              </div>
              <div className="p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                    <p className="text-gray-900 capitalize">{userStatus || '-'}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Aangemaakt op</label>
                    <p className="text-gray-900">{formatDate(guide.created_at || '')}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
