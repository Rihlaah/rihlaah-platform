"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatorService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import type { Organisator, OrganisatorFormData } from "@/lib/types"
import AdminHeader from "@/components/ui/AdminHeader"
import PageContainer from "@/components/ui/PageContainer"
import PageTitle from "@/components/ui/PageTitle"
import SectionTitle from "@/components/ui/SectionTitle"
import Logo from "@/components/ui/Logo"

export default function EditOrganisatorPage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [organisator, setOrganisator] = useState<Organisator | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [formData, setFormData] = useState<OrganisatorFormData>({
    voornaam: "",
    achternaam: "",
    email: "",
    mobiel: "",
    status: "actief"
  })
  
  const router = useRouter()
  const params = useParams()
  const [organisatieId, setOrganisatieId] = useState<string>("")
  const [organisatorId, setOrganisatorId] = useState<string>("")

  // Load params
  useEffect(() => {
    const loadParams = async () => {
      const resolvedParams = await params
      setOrganisatieId(resolvedParams.id as string)
      setOrganisatorId(resolvedParams.organisatorId as string)
    }
    loadParams()
  }, [params])

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setLoading(false)
      
      if (!user) {
        router.push("/login")
      }
    }

    getUser()

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push("/login")
      } else {
        setUser(session.user)
      }
    })

    return () => subscription.unsubscribe()
  }, [router])

  // Load organisator data
  useEffect(() => {
    const loadOrganisator = async () => {
      if (!organisatorId) return
      
      try {
        setLoading(true)
        console.log('Loading organisator with ID:', organisatorId)
        
        // Get organisator by ID using the service
        const organisatorData = await organisatorService.getById(organisatorId)
        
        console.log('Organisator data:', organisatorData)
        
        if (organisatorData) {
          setOrganisator(organisatorData)
          setFormData({
            voornaam: organisatorData.voornaam,
            achternaam: organisatorData.achternaam,
            email: organisatorData.email,
            mobiel: organisatorData.mobiel || "",
            status: organisatorData.status
          })
        } else {
          setError('Organisator niet gevonden')
        }
      } catch (error) {
        console.error('Error loading organisator:', error)
        setError(error instanceof Error ? error.message : 'Er is een fout opgetreden bij het laden van de gegevens.')
      } finally {
        setLoading(false)
      }
    }

    if (user) {
      loadOrganisator()
    }
  }, [user, organisatorId])

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const handleSave = async () => {
    if (!organisator) return
    
    try {
      setSaving(true)
      setError("")

      console.log('Starting save process...')
      console.log('Form data:', formData)

      // Update organisator
      const result = await organisatorService.update(organisator.id, formData)

      console.log('Save successful:', result)

      // Redirect back to organisatie profile
      router.push(`/dashboard/admin/organisaties/${organisatieId}`)
    } catch (error) {
      console.error('Error saving organisator:', error)
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error: error
      })
      
      // Check if it's a limit error
      if (error instanceof Error && error.message.includes('abonnementsplan')) {
        setError(error.message)
      } else {
        setError(`Er is een fout opgetreden bij het opslaan: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!organisator) return
    
    if (!confirm("Weet je zeker dat je deze organisator wilt verwijderen?")) return
    
    try {
      setSaving(true)
      setError("")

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

      // Redirect back to organisatie profile
      router.push(`/dashboard/admin/organisaties/${organisatieId}`)
    } catch (error) {
      console.error('Error deleting organisator:', error)
      setError(`Er is een fout opgetreden bij het verwijderen: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    router.push(`/dashboard/admin/organisaties/${organisatieId}`)
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
        </div>
      </div>
    )
  }

  if (!organisator) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <PageTitle title="Organisator niet gevonden" />
          <button
            onClick={() => router.push(`/dashboard/admin/organisaties/${organisatieId}`)}
            className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors"
          >
            Terug naar organisatie
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organisator-profiel" />

      <PageContainer className="max-w-2xl">
        {/* Page Header */}
        <div className="text-center mb-8">
          <PageTitle title="Organisator bewerken" className="mb-0" />
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-lg p-8 shadow-sm border border-gray-200">
          <SectionTitle title="Gegevens" className="mb-6" />

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm mb-6">
              {error}
            </div>
          )}

          {/* Form Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Voornaam</label>
              <input
                type="text"
                name="voornaam"
                value={formData.voornaam}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                placeholder="Voornaam"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Achternaam</label>
              <input
                type="text"
                name="achternaam"
                value={formData.achternaam}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                placeholder="Achternaam"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">E-mail adres</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                placeholder="E-mail adres"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Mobiel</label>
              <input
                type="tel"
                name="mobiel"
                value={formData.mobiel}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                placeholder="Mobiel"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                name="status"
                value={formData.status}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
              >
                <option value="">Selecteer status</option>
                <option value="actief">Actief</option>
                <option value="inactief">Inactief</option>
                <option value="pending">Pending</option>
              </select>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex justify-between mt-8">
            <button
              onClick={handleDelete}
              disabled={saving}
              className="px-6 py-2 bg-red-500 text-white rounded-md hover:bg-red-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Verwijder
            </button>
            <div className="flex space-x-4">
              <button
                onClick={handleCancel}
                className="px-6 py-2 border border-yellow-400 text-yellow-400 rounded-md hover:bg-yellow-50 transition-colors"
              >
                Annuleer
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-6 py-2 bg-yellow-400 text-white rounded-md hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? "Opslaan..." : "Opslaan"}
              </button>
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
