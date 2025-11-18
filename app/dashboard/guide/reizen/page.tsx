'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import GuideHeader from '@/components/GuideHeader'
import { guideService } from '@/lib/database'
import { getUserData } from '@/lib/authUtils'
import type { Guide } from '@/lib/types'

export default function GuideTravelsPage() {
  const [guide, setGuide] = useState<Guide | null>(null)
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
              Mijn Reizen
            </h1>
            <p className="mt-2 text-gray-600">
              Overzicht van toegewezen reizen en activiteiten
            </p>
          </div>

          {/* Coming Soon */}
          <div className="bg-white rounded-lg shadow">
            <div className="p-12 text-center">
              <div className="mx-auto h-12 w-12 text-gray-400 mb-4">
                <svg fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">
                Binnenkort beschikbaar
              </h3>
              <p className="text-gray-500">
                De reizen functionaliteit wordt binnenkort toegevoegd. Je kunt hier dan je toegewezen reizen bekijken en beheren.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
