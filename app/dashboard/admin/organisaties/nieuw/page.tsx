"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { supabase } from "@/lib/supabaseClient"
import { organisatieWithOrganisatorsService, subscriptionPlanService } from "@/lib/database"
import type { User } from "@supabase/supabase-js"
import type { OrganisatieFormData, OrganisatorFormData, SubscriptionPlan } from "@/lib/types"
import Logo from "@/components/ui/Logo"

// Remove the local interface since we're importing from types

export default function NewOrganisatiePage() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [showBeheerDropdown, setShowBeheerDropdown] = useState(false)
  const router = useRouter()

  // Form data
  const [formData, setFormData] = useState({
    // Organisatiegegevens
    bedrijfsnaam: "",
    adres: "",
    email: "",
    postcode: "",
    telefoon: "",
    plaats: "",
    mobiel: "",
    status: "",
    
    // Contactpersoon
    contactVoornaam: "",
    contactAchternaam: "",
    contactMobiel: "",
    contactEmail: "",
    
    // Facturatiegegevens
    iban: "",
    btwNummer: "",
    facturatieEmail: "",
    kvkNummer: "",
    
    // Abonnementsplan
    abonnementsplan: ""
  })

  const [organisators, setOrganisators] = useState<OrganisatorFormData[]>([])
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    const getUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
      setLoading(false)
      
      if (!user) {
        router.push("/login")
      }
      // TODO: Add role check - redirect if not admin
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

  // Load subscription plans
  useEffect(() => {
    const loadSubscriptionPlans = async () => {
      try {
        const plans = await subscriptionPlanService.getAll()
        setSubscriptionPlans(plans)
      } catch (error) {
        console.error('Error loading subscription plans:', error)
      }
    }

    if (user) {
      loadSubscriptionPlans()
    }
  }, [user])

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push("/login")
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: value
    }))
  }

  const addOrganisator = () => {
    const newOrganisator: OrganisatorFormData = {
      voornaam: "",
      achternaam: "",
      email: "",
      mobiel: "",
      status: "actief"
    }
    setOrganisators(prev => [...prev, newOrganisator])
  }

  const removeOrganisator = (index: number) => {
    setOrganisators(prev => prev.filter((_, i) => i !== index))
  }

  const updateOrganisator = (index: number, field: keyof OrganisatorFormData, value: string) => {
    setOrganisators(prev => prev.map((org, i) => 
      i === index ? { ...org, [field]: value } : org
    ))
  }

  const handleSave = async () => {
    try {
      setSaving(true)
      setError("")

      console.log('Starting save process...')
      console.log('Form data:', formData)
      console.log('Organisators:', organisators)

      // Validate required fields
      if (!formData.bedrijfsnaam || !formData.email || !formData.plaats) {
        setError("Vul alle verplichte velden in")
        return
      }

      // Validate organisators
      for (const org of organisators) {
        if (!org.voornaam || !org.achternaam || !org.email) {
          setError("Vul alle verplichte velden in voor de organisators")
          return
        }
      }

      console.log('Validation passed, saving to database...')

      // Save organisatie with organisators and create user accounts
      const result = await organisatieWithOrganisatorsService.createOrganisatieWithOrganisatorsAndUsers(
        formData,
        organisators
      )

      console.log('Save successful:', result)

      // Redirect to organisaties list
      router.push("/dashboard/admin/organisaties")
    } catch (error) {
      console.error('Error saving organisatie:', error)
      
      // More detailed error logging
      if (error instanceof Error) {
        console.error('Error message:', error.message)
        console.error('Error stack:', error.stack)
        setError(`Er is een fout opgetreden bij het opslaan: ${error.message}`)
      } else if (typeof error === 'string') {
        console.error('String error:', error)
        setError(`Er is een fout opgetreden bij het opslaan: ${error}`)
      } else {
        console.error('Unknown error type:', typeof error, error)
        setError('Er is een onbekende fout opgetreden bij het opslaan van de organisatie.')
      }
    } finally {
      setSaving(false)
    }
  }


  const handleCancel = () => {
    router.push("/dashboard/admin/organisaties")
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="text-center">
          <Logo size="2xl" showTagline={true} className="mb-4" />
          <p className="text-gray-500">Laden...</p>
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
                <Logo size="lg" showTagline={false} />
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
                      <a href="/dashboard/admin/organisaties" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 transition-colors bg-yellow-50">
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

      {/* Main Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title */}
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-yellow-400">Organisatie toevoegen</h1>
        </div>

        {/* Form Card */}
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-8">
          {/* Organisatiegegevens Section */}
          <div className="mb-8">
            <h2 className="text-xl font-bold text-gray-800 mb-6">Organisatiegegevens</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Bedrijfsnaam</label>
                <input
                  type="text"
                  name="bedrijfsnaam"
                  value={formData.bedrijfsnaam}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Bedrijfsnaam"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Adres</label>
                <input
                  type="text"
                  name="adres"
                  value={formData.adres}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Adres"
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
                <label className="block text-sm font-medium text-gray-700 mb-2">Postcode</label>
                <input
                  type="text"
                  name="postcode"
                  value={formData.postcode}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Postcode"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Telefoon</label>
                <input
                  type="tel"
                  name="telefoon"
                  value={formData.telefoon}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Telefoon"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Plaats</label>
                <input
                  type="text"
                  name="plaats"
                  value={formData.plaats}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Plaats"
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
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                >
                  <option value="">Selecteer status</option>
                  <option value="actief">Actief</option>
                  <option value="inactief">Inactief</option>
                  <option value="pending">Pending</option>
                </select>
              </div>
            </div>
          </div>

          {/* Contactpersoon Section */}
          <div className="mb-8">
            <h2 className="text-xl font-bold text-gray-800 mb-6">Contactpersoon</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Voornaam</label>
                <input
                  type="text"
                  name="contactVoornaam"
                  value={formData.contactVoornaam}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Voornaam"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Achternaam</label>
                <input
                  type="text"
                  name="contactAchternaam"
                  value={formData.contactAchternaam}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Achternaam"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Mobiel</label>
                <input
                  type="tel"
                  name="contactMobiel"
                  value={formData.contactMobiel}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Mobiel"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">E-mailadres</label>
                <input
                  type="email"
                  name="contactEmail"
                  value={formData.contactEmail}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="E-mail adres"
                />
              </div>
            </div>
          </div>

          {/* Facturatiegegevens Section */}
          <div className="mb-8">
            <h2 className="text-xl font-bold text-gray-800 mb-6">Facturatiegegevens</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">IBAN</label>
                <input
                  type="text"
                  name="iban"
                  value={formData.iban}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="IBAN"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">BTW-nummer</label>
                <input
                  type="text"
                  name="btwNummer"
                  value={formData.btwNummer}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="BTW-nummer"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">E-mail adres</label>
                <input
                  type="email"
                  name="facturatieEmail"
                  value={formData.facturatieEmail}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="Facturatie e-mail"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">KVK-nummer</label>
                <input
                  type="text"
                  name="kvkNummer"
                  value={formData.kvkNummer}
                  onChange={handleInputChange}
                  className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                  placeholder="KVK-nummer"
                />
              </div>
            </div>
          </div>

          {/* Abonnementsplan Section */}
          <div className="mb-8">
            <h2 className="text-xl font-bold text-gray-800 mb-6">Abonnementsplan</h2>
            <div className="max-w-md">
              <label className="block text-sm font-medium text-gray-700 mb-2">Selecteer abonnementsplan</label>
              <select
                name="abonnementsplan"
                value={formData.abonnementsplan}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
              >
                <option value="">Selecteer abonnementsplan</option>
                {subscriptionPlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.naam} - €{plan.prijs.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Administrator Section */}
          <div className="mb-8">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold text-gray-800">Administrator</h2>
              <button
                onClick={addOrganisator}
                className="bg-yellow-400 text-white font-medium px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors"
              >
                Toevoegen
              </button>
            </div>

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
                    {organisators.map((organisator, index) => (
                      <tr key={index} className="border-b border-gray-100">
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={organisator.voornaam}
                            onChange={(e) => updateOrganisator(index, 'voornaam', e.target.value)}
                            className="w-full px-2 py-1 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                            placeholder="Voornaam"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="text"
                            value={organisator.achternaam}
                            onChange={(e) => updateOrganisator(index, 'achternaam', e.target.value)}
                            className="w-full px-2 py-1 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                            placeholder="Achternaam"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="email"
                            value={organisator.email}
                            onChange={(e) => updateOrganisator(index, 'email', e.target.value)}
                            className="w-full px-2 py-1 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                            placeholder="E-mail"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <input
                            type="tel"
                            value={organisator.mobiel}
                            onChange={(e) => updateOrganisator(index, 'mobiel', e.target.value)}
                            className="w-full px-2 py-1 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                            placeholder="Mobiel"
                          />
                        </td>
                        <td className="py-3 px-4">
                          <select
                            value={organisator.status}
                            onChange={(e) => updateOrganisator(index, 'status', e.target.value)}
                            className="w-full px-2 py-1 border-b border-gray-300 focus:outline-none focus:border-yellow-400"
                          >
                            <option value="">Selecteer status</option>
                            <option value="actief">Actief</option>
                            <option value="inactief">Inactief</option>
                            <option value="pending">Pending</option>
                          </select>
                        </td>
                        <td className="py-3 px-4">
                          <button
                            onClick={() => removeOrganisator(index)}
                            className="text-red-500 hover:text-red-700 transition-colors"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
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
                <p>Nog geen administrators toegevoegd. Klik op "Toevoegen" om er een toe te voegen.</p>
              </div>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm mb-4">
            {error}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex justify-end space-x-4 mt-8">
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
      </main>
    </div>
  )
}
