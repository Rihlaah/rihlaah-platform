'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService, pilgrimService } from '@/lib/database'
import { getUserData } from '@/lib/authUtils'
import PilgrimHeader from '@/components/ui/PilgrimHeader'

export default function PilgrimDashboard() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [pilgrim, setPilgrim] = useState<any>(null)
  const [organisatie, setOrganisatie] = useState<any>(null)
  const [loading, setLoading] = useState(true)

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

        // If organisatie is not in userData but organisatie_id exists, fetch it via API
        if (!userData.organisatie && userData.organisatie_id) {
          try {
            const response = await fetch(`/api/organisaties/${userData.organisatie_id}`)
            if (response.ok) {
              const orgData = await response.json()
              setOrganisatie(orgData)
            } else {
              console.error('Pilgrim Dashboard - Error fetching organisatie via API:', response.statusText)
            }
          } catch (error) {
            console.error('Pilgrim Dashboard - Exception fetching organisatie via API:', error)
          }
        } else if (userData.organisatie) {
          setOrganisatie(userData.organisatie)
        }

        // Get pilgrim data (use organisatie_id if available for multi-org support)
        const organisatieId = userData.organisatie_id || (organisatie?.id)
        const pilgrimData = await pilgrimService.getByAuthUserId(authUser.id, organisatieId || undefined)
        setPilgrim(pilgrimData)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <PilgrimHeader currentPage="dashboard" />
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
      <PilgrimHeader currentPage="dashboard" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Welcome Section */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">
            Welkom, {pilgrim?.voornaam} {pilgrim?.achternaam}
          </h1>
          {(user?.organisatie || organisatie) && (
            <p className="text-lg text-gray-600 mt-2">
              Jij bent pelgrim bij organisatie {(user?.organisatie || organisatie)?.bedrijfsnaam}.
            </p>
          )}
          <p className="text-lg text-gray-600 mt-2">Jouw persoonlijke pelgrim dashboard</p>
        </div>

        {/* Dashboard Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {/* Upcoming Trips */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">Aankomende reizen</h2>
              <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              </div>
            </div>
            <p className="text-gray-600 mb-4">Bekijk je aankomende reizen en reisdetails</p>
            <button
              onClick={() => router.push('/dashboard/pilgrim/reizen')}
              className="w-full bg-yellow-400 text-gray-800 py-2 px-4 rounded-lg hover:bg-yellow-500 transition-colors font-medium"
            >
              Bekijk reizen
            </button>
          </div>

          {/* Bookings */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">Boekingen</h2>
              <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
            </div>
            <p className="text-gray-600 mb-4">Beheer je boekingen en betalingen</p>
            <button
              onClick={() => router.push('/dashboard/pilgrim/boekingen')}
              className="w-full bg-blue-400 text-white py-2 px-4 rounded-lg hover:bg-blue-500 transition-colors font-medium"
            >
              Bekijk boekingen
            </button>
          </div>

          {/* Profile */}
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold text-gray-800">Profiel</h2>
              <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              </div>
            </div>
            <p className="text-gray-600 mb-4">Bewerk je persoonlijke gegevens</p>
            <button
              onClick={() => router.push('/dashboard/pilgrim/profiel')}
              className="w-full bg-green-400 text-white py-2 px-4 rounded-lg hover:bg-green-500 transition-colors font-medium"
            >
              Bewerk profiel
            </button>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="mt-8">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">Recente activiteit</h2>
            <div className="text-center py-8">
              <div className="text-gray-400 mb-2">
                <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
              <p className="text-gray-500">Nog geen recente activiteit</p>
              <p className="text-sm text-gray-400">Je activiteiten verschijnen hier zodra je reizen boekt</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
