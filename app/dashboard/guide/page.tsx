'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import GuideHeader from '@/components/GuideHeader'
import { guideService, userService } from '@/lib/database'
import { getUserData } from '@/lib/authUtils'
import type { Guide } from '@/lib/types'

export default function GuideDashboard() {
  const [guide, setGuide] = useState<Guide | null>(null)
  const [userStatus, setUserStatus] = useState<string | null>(null)
  const [userData, setUserData] = useState<any>(null)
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
        const userDataResult = await getUserData(user.id)
        if (!userDataResult) {
          router.push('/login')
          return
        }
        
        setUserData(userDataResult)
        setUserStatus(userDataResult?.status || null)

        // Get guide data (use organisatie_id if available for multi-org support)
        const organisatieId = userDataResult.organisatie_id
        const guideData = await guideService.getByAuthUserId(user.id, organisatieId || undefined)
        if (!guideData) {
          setError('Begeleider niet gevonden')
          return
        }

        setGuide(guideData)
        
        // If organisatie is not in userData but organisatie_id exists, fetch it via API
        if (!userDataResult?.organisatie && userDataResult?.organisatie_id) {
          try {
            const response = await fetch(`/api/organisaties/${userDataResult.organisatie_id}`)
            if (response.ok) {
              const orgData = await response.json()
              setUserData({ ...userDataResult, organisatie: orgData })
            } else {
              console.error('Guide Dashboard - Error fetching organisatie via API:', response.statusText)
            }
          } catch (error) {
            console.error('Guide Dashboard - Exception fetching organisatie via API:', error)
          }
        }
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
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="bg-white p-6 rounded-lg shadow">
                    <div className="h-4 bg-gray-200 rounded w-3/4 mb-4"></div>
                    <div className="h-8 bg-gray-200 rounded w-1/2"></div>
                  </div>
                ))}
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
          {/* Welcome Section */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-gray-900">
              Welkom, {guide.voornaam} {guide.achternaam}
            </h1>
            {userData?.organisatie && (
              <p className="mt-2 text-gray-600">
                Jij bent begeleider bij organisatie {userData.organisatie.bedrijfsnaam}.
              </p>
            )}
            <p className="mt-2 text-gray-600">
              Begeleider Dashboard - Overzicht van je activiteiten
            </p>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-gray-900">📅</span>
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Aankomende Reizen
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        0
                      </dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-gray-900">✅</span>
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Voltooide Reizen
                      </dt>
                      <dd className="text-lg font-medium text-gray-900">
                        0
                      </dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white overflow-hidden shadow rounded-lg">
              <div className="p-5">
                <div className="flex items-center">
                  <div className="flex-shrink-0">
                    <div className="w-8 h-8 bg-yellow-400 rounded-full flex items-center justify-center">
                      <span className="text-sm font-medium text-gray-900">📋</span>
                    </div>
                  </div>
                  <div className="ml-5 w-0 flex-1">
                    <dl>
                      <dt className="text-sm font-medium text-gray-500 truncate">
                        Status
                      </dt>
                      <dd className="text-lg font-medium text-gray-900 capitalize">
                        {userStatus || '-'}
                      </dd>
                    </dl>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white shadow rounded-lg">
            <div className="px-4 py-5 sm:p-6">
              <h3 className="text-lg leading-6 font-medium text-gray-900 mb-4">
                Snelle Acties
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <button
                  onClick={() => router.push('/dashboard/guide/profiel')}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-yellow-400 hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-400"
                >
                  Mijn Profiel Bekijken
                </button>
                <button
                  onClick={() => router.push('/dashboard/guide/reizen')}
                  className="inline-flex items-center px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-400"
                >
                  Mijn Reizen Bekijken
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
