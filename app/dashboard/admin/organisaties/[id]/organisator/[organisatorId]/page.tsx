"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatorService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import type { Organisator, OrganisatorFormData } from "@/lib/types"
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
  const organisatieId = params.id as string
  const organisatorId = params.organisatorId as string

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
        
        // Get organisator by ID
        const { data, error } = await supabase
          .from('organisators')
          .select('*')
          .eq('id', organisatorId)
          .single()
        
        console.log('Organisator data:', { data, error })
        
        if (error) {
          console.error('Error loading organisator:', error)
          throw new Error(`Database error: ${error.message}`)
        }
        
        if (data) {
          setOrganisator(data)
          setFormData({
            voornaam: data.voornaam,
            achternaam: data.achternaam,
            email: data.email,
            mobiel: data.mobiel || "",
            status: data.status
          })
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

      await organisatorService.delete(organisator.id)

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
          <h1 className="text-2xl font-bold text-gray-800 mb-4">Organisator niet gevonden</h1>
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
      {/* Header/Navigation */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center py-4">
            {/* Logo */}
            <div className="flex items-center">
              <Logo size="xl" showTagline={false} />
            </div>

            {/* Navigation Links */}
            <nav className="hidden md:flex space-x-8">
              <a href="/dashboard/admin" className="text-gray-600 hover:text-gray-800 transition-colors">Dashboard</a>
              <a href="/dashboard/admin/organisaties" className="text-gray-800 font-medium border-b-2 border-yellow-400 pb-1">Beheer</a>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Berichten</a>
            </nav>

            {/* User Profile */}
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-800">Anass</p>
                <p className="text-xs text-gray-500">Admin</p>
              </div>
              <button
                onClick={() => {
                  supabase.auth.signOut()
                  router.push("/login")
                }}
                className="bg-yellow-400 w-10 h-10 rounded-full flex items-center justify-center hover:bg-yellow-500 transition-colors"
              >
                <svg className="w-5 h-5 text-gray-800" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" clipRule="evenodd" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-yellow-400 mb-2">Organisator bewerken</h1>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-lg p-8 shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800 mb-6">Gegevens</h2>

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
      </main>
    </div>
  )
}
