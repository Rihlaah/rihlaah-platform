"use client"

import { useEffect, useState } from "react"
import { useRouter, useParams } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieService, organisatorService } from "@/lib/database"
import { createAuthUser } from "@/lib/authAdmin"
import type { User } from "@supabase/supabase-js"
import type { Organisatie, Organisator, OrganisatieFormData, OrganisatorFormData } from "@/lib/types"
import Logo from "@/components/ui/Logo"

export default function OrganisatieProfilePage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null)
  const [organisators, setOrganisators] = useState<Organisator[]>([])
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [showAddOrganisator, setShowAddOrganisator] = useState(false)
  const [newOrganisator, setNewOrganisator] = useState<OrganisatorFormData>({
    voornaam: "",
    achternaam: "",
    email: "",
    mobiel: "",
    status: "actief"
  })
  
  const router = useRouter()
  const params = useParams()
  const organisatieId = params.id as string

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

  // Load organisatie and organisators
  useEffect(() => {
    const loadData = async () => {
      if (!organisatieId) return
      
      try {
        setLoading(true)
        const [organisatieData, organisatorsData] = await Promise.all([
          organisatieService.getById(organisatieId),
          organisatorService.getByOrganisatieId(organisatieId)
        ])
        
        setOrganisatie(organisatieData)
        setOrganisators(organisatorsData)
      } catch (error) {
        console.error('Error loading data:', error)
        setError("Er is een fout opgetreden bij het laden van de gegevens.")
      } finally {
        setLoading(false)
      }
    }

    if (user) {
      loadData()
    }
  }, [user, organisatieId])

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showBeheerDropdown) {
        const target = event.target as Element
        if (!target.closest('.dropdown-container')) {
          setShowBeheerDropdown(false)
        }
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [showBeheerDropdown])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!organisatie) return
    
    const { name, value } = e.target
    setOrganisatie(prev => prev ? {
      ...prev,
      [name]: value
    } : null)
  }

  const handleSave = async () => {
    if (!organisatie) return
    
    try {
      setSaving(true)
      setError("")

      console.log('Starting save process...')
      console.log('Organisatie data:', organisatie)

      // Update organisatie
      const result = await organisatieService.update(organisatie.id, {
        bedrijfsnaam: organisatie.bedrijfsnaam,
        adres: organisatie.adres,
        email: organisatie.email,
        postcode: organisatie.postcode,
        telefoon: organisatie.telefoon,
        plaats: organisatie.plaats,
        mobiel: organisatie.mobiel,
        status: organisatie.status,
        contactVoornaam: organisatie.contact_voornaam,
        contactAchternaam: organisatie.contact_achternaam,
        contactMobiel: organisatie.contact_mobiel,
        contactEmail: organisatie.contact_email,
        iban: organisatie.iban,
        btw_nummer: organisatie.btw_nummer,
        facturatie_email: organisatie.facturatie_email,
        kvk_nummer: organisatie.kvk_nummer,
        abonnementsplan: organisatie.abonnementsplan
      })

      console.log('Save successful:', result)
      setEditing(false)
    } catch (error) {
      console.error('Error saving organisatie:', error)
      console.error('Error details:', {
        message: error instanceof Error ? error.message : 'Unknown error',
        stack: error instanceof Error ? error.stack : undefined,
        error: error
      })
      setError(`Er is een fout opgetreden bij het opslaan: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
    } finally {
      setSaving(false)
    }
  }

  const handleAddOrganisator = async () => {
    if (!organisatie) return
    
    try {
      setSaving(true)
      setError("")

      // Create auth user first
      const authUserId = await createAuthUser(newOrganisator.email)
      
      // Create organisator with user account
      const result = await organisatorService.createWithUser(organisatie.id, newOrganisator, authUserId)
      
      console.log('Organisator with user created:', result)
      
      // Reload organisators
      const organisatorsData = await organisatorService.getByOrganisatieId(organisatie.id)
      setOrganisators(organisatorsData)
      
      // Reset form
      setNewOrganisator({
        voornaam: "",
        achternaam: "",
        email: "",
        mobiel: "",
        status: "actief"
      })
      setShowAddOrganisator(false)
    } catch (error) {
      console.error('Error adding organisator:', error)
      setError("Er is een fout opgetreden bij het toevoegen van de organisator.")
    } finally {
      setSaving(false)
    }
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

  if (!organisatie) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-gray-800 mb-4">Organisatie niet gevonden</h1>
          <button
            onClick={() => router.push("/dashboard/admin/organisaties")}
            className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors"
          >
            Terug naar organisaties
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
              <button onClick={() => router.push('/dashboard/admin')} className="hover:opacity-80 transition-opacity">
                <Logo size="xl" showTagline={false} />
              </button>
            </div>

            {/* Navigation Links */}
            <nav className="hidden md:flex space-x-8">
              <a href="/dashboard/admin" className="text-gray-600 hover:text-gray-800 transition-colors">Dashboard</a>
              <div className="relative dropdown-container">
                <button
                  onClick={() => setShowBeheerDropdown(!showBeheerDropdown)}
                  className="text-gray-800 font-medium border-b-2 border-yellow-400 pb-1 flex items-center space-x-1"
                >
                  <span>Beheer</span>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                
                {/* Dropdown Menu */}
                {showBeheerDropdown && (
                  <div className="absolute top-full left-0 mt-2 w-48 bg-white rounded-md shadow-lg border border-gray-200 z-50">
                    <div className="py-1">
                      <a href="/dashboard/admin/organisaties" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Organisaties
                      </a>
                      <a href="#" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Gebruikers
                      </a>
                      <a href="#" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors">
                        Abonnementen
                      </a>
                    </div>
                  </div>
                )}
              </div>
              <a href="#" className="text-gray-600 hover:text-gray-800 transition-colors">Berichten</a>
            </nav>

            {/* User Profile */}
            <div className="flex items-center space-x-4">
              <div className="text-right">
                <p className="text-sm font-medium text-gray-800">Anass</p>
                <p className="text-xs text-gray-500">Admin</p>
              </div>
              <button
                onClick={handleSignOut}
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

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-bold text-gray-800">{organisatie.bedrijfsnaam}</h1>
            <p className="text-gray-600 mt-1">Organisatieprofiel</p>
          </div>
          <div className="flex space-x-4">
            <button
              onClick={() => router.push("/dashboard/admin/organisaties")}
              className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
            >
              Terug
            </button>
            {editing ? (
              <div className="flex space-x-2">
                <button
                  onClick={() => setEditing(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="px-4 py-2 bg-yellow-400 text-white rounded-md hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? "Opslaan..." : "Opslaan"}
                </button>
              </div>
            ) : (
              <button
                onClick={() => setEditing(true)}
                className="px-4 py-2 bg-yellow-400 text-white rounded-md hover:bg-yellow-500 transition-colors"
              >
                Bewerken
              </button>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm mb-6">
            {error}
          </div>
        )}

        <div className="space-y-8">
          {/* Organisatiegegevens */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Organisatiegegevens</h2>
              {editing && (
                <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Bedrijfsnaam</label>
                {editing ? (
                  <input
                    type="text"
                    name="bedrijfsnaam"
                    value={organisatie.bedrijfsnaam}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.bedrijfsnaam}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Adres</label>
                {editing ? (
                  <input
                    type="text"
                    name="adres"
                    value={organisatie.adres}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.adres}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres</label>
                {editing ? (
                  <input
                    type="email"
                    name="email"
                    value={organisatie.email}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.email}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Postcode</label>
                {editing ? (
                  <input
                    type="text"
                    name="postcode"
                    value={organisatie.postcode}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.postcode}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Telefoon</label>
                {editing ? (
                  <input
                    type="tel"
                    name="telefoon"
                    value={organisatie.telefoon || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.telefoon || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plaats</label>
                {editing ? (
                  <input
                    type="text"
                    name="plaats"
                    value={organisatie.plaats}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.plaats}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                {editing ? (
                  <input
                    type="tel"
                    name="mobiel"
                    value={organisatie.mobiel || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.mobiel || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                {editing ? (
                  <select
                    name="status"
                    value={organisatie.status}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="pending">Pending</option>
                  </select>
                ) : (
                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                    organisatie.status === 'actief' 
                      ? 'bg-green-100 text-green-800' 
                      : organisatie.status === 'inactief'
                      ? 'bg-red-100 text-red-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {organisatie.status}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Contactpersoon */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Contactpersoon</h2>
              {editing && (
                <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Naam</label>
                {editing ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      name="contact_voornaam"
                      value={organisatie.contact_voornaam}
                      onChange={handleInputChange}
                      placeholder="Voornaam"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                    <input
                      type="text"
                      name="contact_achternaam"
                      value={organisatie.contact_achternaam}
                      onChange={handleInputChange}
                      placeholder="Achternaam"
                      className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                  </div>
                ) : (
                  <p className="text-gray-800">{organisatie.contact_voornaam} {organisatie.contact_achternaam}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">E-mailadres</label>
                {editing ? (
                  <input
                    type="email"
                    name="contact_email"
                    value={organisatie.contact_email || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.contact_email || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                {editing ? (
                  <input
                    type="tel"
                    name="contact_mobiel"
                    value={organisatie.contact_mobiel || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.contact_mobiel || "-"}</p>
                )}
              </div>
            </div>
          </div>

          {/* Facturatiegegevens */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Facturatiegegevens</h2>
              {editing && (
                <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">IBAN</label>
                {editing ? (
                  <input
                    type="text"
                    name="iban"
                    value={organisatie.iban || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.iban || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">BTW-nummer</label>
                {editing ? (
                  <input
                    type="text"
                    name="btw_nummer"
                    value={organisatie.btw_nummer || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.btw_nummer || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres</label>
                {editing ? (
                  <input
                    type="email"
                    name="facturatie_email"
                    value={organisatie.facturatie_email || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.facturatie_email || "-"}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">KVK-nummer</label>
                {editing ? (
                  <input
                    type="text"
                    name="kvk_nummer"
                    value={organisatie.kvk_nummer || ""}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                ) : (
                  <p className="text-gray-800">{organisatie.kvk_nummer || "-"}</p>
                )}
              </div>
            </div>
          </div>

          {/* Abonnementsplan */}
          <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-800">Abonnementsplan</h2>
              {editing && (
                <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                </svg>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Huidig plan</label>
                {editing ? (
                  <select
                    name="abonnementsplan"
                    value={organisatie.abonnementsplan}
                    onChange={handleInputChange}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  >
                    <option value="basic">Basic</option>
                    <option value="premium">Premium</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                ) : (
                  <p className="text-gray-800 capitalize">{organisatie.abonnementsplan}</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Startdatum</label>
                <p className="text-gray-800">12-03-2025</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Einddatum</label>
                <p className="text-gray-800">12-03-2026</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                  Actief
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Organisators */}
        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 mt-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-gray-800">Organisator</h2>
            <button
              onClick={() => setShowAddOrganisator(!showAddOrganisator)}
              className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors flex items-center space-x-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              <span>Toevoegen</span>
            </button>
          </div>

          {/* Add Organisator Form */}
          {showAddOrganisator && (
            <div className="bg-gray-50 rounded-lg p-4 mb-6">
              <h3 className="text-md font-medium text-gray-800 mb-4">Nieuwe organisator toevoegen</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
                <input
                  type="text"
                  placeholder="Voornaam"
                  value={newOrganisator.voornaam}
                  onChange={(e) => setNewOrganisator(prev => ({ ...prev, voornaam: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <input
                  type="text"
                  placeholder="Achternaam"
                  value={newOrganisator.achternaam}
                  onChange={(e) => setNewOrganisator(prev => ({ ...prev, achternaam: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <input
                  type="email"
                  placeholder="E-mail"
                  value={newOrganisator.email}
                  onChange={(e) => setNewOrganisator(prev => ({ ...prev, email: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <input
                  type="tel"
                  placeholder="Mobiel"
                  value={newOrganisator.mobiel}
                  onChange={(e) => setNewOrganisator(prev => ({ ...prev, mobiel: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                />
                <select
                  value={newOrganisator.status}
                  onChange={(e) => setNewOrganisator(prev => ({ ...prev, status: e.target.value }))}
                  className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                >
                  <option value="actief">Actief</option>
                  <option value="inactief">Inactief</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
              <div className="flex justify-end space-x-2 mt-4">
                <button
                  onClick={() => setShowAddOrganisator(false)}
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded-md hover:bg-gray-50 transition-colors"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleAddOrganisator}
                  disabled={saving || !newOrganisator.voornaam || !newOrganisator.achternaam || !newOrganisator.email}
                  className="px-4 py-2 bg-yellow-400 text-white rounded-md hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {saving ? "Toevoegen..." : "Toevoegen"}
                </button>
              </div>
            </div>
          )}

          {/* Organisators Table */}
          {organisators.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-3 px-4 text-gray-800 font-medium">Voornaam</th>
                    <th className="text-left py-3 px-4 text-gray-800 font-medium">Achternaam</th>
                    <th className="text-left py-3 px-4 text-gray-800 font-medium">E-mail adres</th>
                    <th className="text-left py-3 px-4 text-gray-800 font-medium">Mobiel</th>
                    <th className="text-left py-3 px-4 text-gray-800 font-medium">Status</th>
                    <th className="text-left py-3 px-4 text-gray-800 font-medium"></th>
                  </tr>
                </thead>
                <tbody>
                  {organisators.map((organisator) => (
                    <tr key={organisator.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4 text-gray-800">{organisator.voornaam}</td>
                      <td className="py-3 px-4 text-gray-800">{organisator.achternaam}</td>
                      <td className="py-3 px-4 text-gray-800">{organisator.email}</td>
                      <td className="py-3 px-4 text-gray-800">{organisator.mobiel || "-"}</td>
                      <td className="py-3 px-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                          organisator.status === 'actief' 
                            ? 'bg-green-100 text-green-800' 
                            : organisator.status === 'inactief'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {organisator.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <button 
                          onClick={() => router.push(`/dashboard/admin/organisaties/${organisatie.id}/organisator/${organisator.id}`)}
                          className="text-yellow-400 hover:text-yellow-600 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="text-center py-8 text-gray-500">
              <svg className="w-12 h-12 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z" />
              </svg>
              <p className="text-lg font-medium text-gray-700 mb-2">Geen organisators gevonden</p>
              <p className="text-sm text-gray-500">Klik op "Toevoegen" om een nieuwe organisator toe te voegen.</p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
