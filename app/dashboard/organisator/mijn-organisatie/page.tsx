"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { userService, organisatieService, subscriptionPlanService, organizationSubscriptionService, organisatorService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import type { Organisatie, UserWithOrganisatie, SubscriptionPlan, OrganizationSubscriptionWithDetails, Organisator } from '@/lib/types'

export default function MijnOrganisatiePage() {
  const router = useRouter()
  const [user, setUser] = useState<UserWithOrganisatie | null>(null)
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null)
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan | null>(null)
  const [organizationSubscription, setOrganizationSubscription] = useState<OrganizationSubscriptionWithDetails | null>(null)
  const [organisatoren, setOrganisatoren] = useState<Organisator[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Edit states
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editFormData, setEditFormData] = useState<any>({})
  const [saving, setSaving] = useState(false)
  
  // Organisator management states
  const [showAddOrganisator, setShowAddOrganisator] = useState(false)
  const [newOrganisatorData, setNewOrganisatorData] = useState({
    voornaam: '',
    achternaam: '',
    email: '',
    telefoon: '',
    mobiel: ''
  })
  const [addingOrganisator, setAddingOrganisator] = useState(false)

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        setError(null)

        console.log('MijnOrganisatiePage: Starting to load data...')

        // Get current user
        const { data: { user: authUser } } = await supabase.auth.getUser()
        console.log('MijnOrganisatiePage: Auth user:', authUser?.id)
        
        if (!authUser) {
          console.log('MijnOrganisatiePage: No auth user, redirecting to login')
          router.push('/login')
          return
        }

        // Get user data with organisation info
        console.log('MijnOrganisatiePage: Getting user data for auth user:', authUser.id)
        
        // Try to get user data with a simpler query first
        let userData
        try {
          userData = await userService.getById(authUser.id)
          console.log('MijnOrganisatiePage: User data with joins:', userData)
        } catch (joinError) {
          console.warn('MijnOrganisatiePage: Join query failed, trying simple query:', joinError)
          // Fallback to simple query without joins
          const { data: simpleUserData, error: simpleError } = await supabase
            .from('users')
            .select('*')
            .eq('auth_user_id', authUser.id)
            .single()
          
          if (simpleError) {
            console.error('MijnOrganisatiePage: Simple query also failed:', simpleError)
            throw simpleError
          }
          
          userData = simpleUserData
          console.log('MijnOrganisatiePage: User data simple query:', userData)
        }
        
        if (!userData) {
          console.log('MijnOrganisatiePage: No user data found')
          setError('Gebruiker niet gevonden')
          return
        }

        setUser(userData)

        // Get organisation data if user has an organisation
        if (userData.organisatie_id) {
          console.log('MijnOrganisatiePage: Getting organisation data for:', userData.organisatie_id)
          try {
            const organisatieData = await organisatieService.getById(userData.organisatie_id)
            console.log('MijnOrganisatiePage: Organisation data:', organisatieData)
            setOrganisatie(organisatieData)
            
            // Load organization subscription data (includes start/end dates)
            console.log('MijnOrganisatiePage: Loading organization subscription for:', userData.organisatie_id)
            let subscriptionData = null
            try {
              subscriptionData = await organizationSubscriptionService.getByOrganisatieId(userData.organisatie_id)
              
              // Handle array response - take first element if it's an array
              const actualSubscriptionData = Array.isArray(subscriptionData) ? subscriptionData[0] : subscriptionData
              
              setOrganizationSubscription(actualSubscriptionData)
              
              // If we have subscription data, also load the plan details
              if (actualSubscriptionData && actualSubscriptionData.plan_id) {
                try {
                  const planData = await subscriptionPlanService.getById(actualSubscriptionData.plan_id)
                  setSubscriptionPlan(planData)
                } catch (planError) {
                  console.error('MijnOrganisatiePage: Error loading subscription plan:', planError)
                }
              }
            } catch (subscriptionError) {
              console.error('MijnOrganisatiePage: Error loading organization subscription:', subscriptionError)
            }
            
            // Fallback to legacy abonnementsplan if no subscription found
            const actualSubscriptionData = Array.isArray(subscriptionData) ? subscriptionData[0] : subscriptionData
            
            if (!actualSubscriptionData && organisatieData.abonnementsplan) {
              try {
                const planData = await subscriptionPlanService.getById(organisatieData.abonnementsplan)
                setSubscriptionPlan(planData)
              } catch (planError) {
                console.error('MijnOrganisatiePage: Error loading legacy subscription plan:', planError)
              }
            }
            
            // Load organisatoren for this organisation
            try {
              const organisatorenData = await organisatorService.getByOrganisatieId(userData.organisatie_id)
              setOrganisatoren(organisatorenData)
            } catch (organisatorenError) {
              console.error('MijnOrganisatiePage: Error loading organisatoren:', organisatorenError)
            }
          } catch (orgError) {
            console.error('MijnOrganisatiePage: Error getting organisation data:', orgError)
            // Don't throw here, just log the error and continue without organisation data
            console.warn('MijnOrganisatiePage: Continuing without organisation data')
          }
        } else {
          console.log('MijnOrganisatiePage: User has no organisation_id')
        }
      } catch (error) {
        console.error('Error loading data:', error)
        console.error('Error details:', {
          message: error instanceof Error ? error.message : 'Unknown error',
          stack: error instanceof Error ? error.stack : undefined,
          error: error
        })
        setError(`Er is een fout opgetreden bij het laden van de gegevens: ${error instanceof Error ? error.message : 'Onbekende fout'}`)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [router])

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatDateOnly = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  // Edit functions
  const handleEditSection = (section: string) => {
    setEditingSection(section)
    // Initialize form data with current values
    if (organisatie) {
      setEditFormData({ ...organisatie })
    }
  }

  const handleCancelEdit = () => {
    setEditingSection(null)
    setEditFormData({})
  }

  const handleInputChange = (field: string, value: string) => {
    setEditFormData((prev: any) => ({
      ...prev,
      [field]: value
    }))
  }

  const handleSaveSection = async () => {
    if (!organisatie) return
    
    setSaving(true)
    try {
      // Map database field names to form field names expected by organisatieService.update
      const mappedFormData = {
        bedrijfsnaam: editFormData.bedrijfsnaam,
        adres: editFormData.adres,
        email: editFormData.email,
        postcode: editFormData.postcode,
        telefoon: editFormData.telefoon,
        plaats: editFormData.plaats,
        mobiel: editFormData.mobiel,
        status: editFormData.status,
        contactVoornaam: editFormData.contact_voornaam,
        contactAchternaam: editFormData.contact_achternaam,
        contactMobiel: editFormData.contact_mobiel,
        contactEmail: editFormData.contact_email,
        iban: editFormData.iban,
        btw_nummer: editFormData.btw_nummer,
        facturatie_email: editFormData.facturatie_email,
        kvk_nummer: editFormData.kvk_nummer,
        abonnementsplan: editFormData.abonnementsplan
      }
      
      console.log('Sending mapped form data:', mappedFormData)
      
      // Update the organisation data
      const updatedOrganisatie = await organisatieService.update(organisatie.id, mappedFormData)
      
      // Update the local state with the returned data
      setOrganisatie(updatedOrganisatie)
      
      // Exit edit mode
      setEditingSection(null)
      setEditFormData({})
      
      console.log('Organisatie updated successfully:', updatedOrganisatie)
    } catch (error) {
      console.error('Error updating organisatie:', error)
      setError('Er is een fout opgetreden bij het opslaan van de wijzigingen')
    } finally {
      setSaving(false)
    }
  }

  // Organisator management functions
  const handleAddOrganisator = async () => {
    if (!organisatie || !user?.organisatie_id) return
    
    setAddingOrganisator(true)
    try {
      // Check if we can add more organisatoren
      const canAdd = await organisatorService.canAddOrganisator(user.organisatie_id)
      if (!canAdd) {
        setError('Het maximum aantal organisatoren voor dit abonnement is bereikt.')
        return
      }

      // Create the new organisator
      const newOrganisator = await organisatorService.createWithUser({
        voornaam: newOrganisatorData.voornaam,
        achternaam: newOrganisatorData.achternaam,
        email: newOrganisatorData.email,
        telefoon: newOrganisatorData.telefoon,
        mobiel: newOrganisatorData.mobiel,
        organisatie_id: user.organisatie_id
      })

      // Reload organisatoren list
      const organisatorenData = await organisatorService.getByOrganisatieId(user.organisatie_id)
      setOrganisatoren(organisatorenData)
      
      // Reset form and close modal
      setNewOrganisatorData({
        voornaam: '',
        achternaam: '',
        email: '',
        telefoon: '',
        mobiel: ''
      })
      setShowAddOrganisator(false)
    } catch (error) {
      console.error('Error adding organisator:', error)
      setError('Er is een fout opgetreden bij het toevoegen van de organisator')
    } finally {
      setAddingOrganisator(false)
    }
  }

  const handleEditOrganisator = (organisatorId: string) => {
    router.push(`/dashboard/organisator/organisatoren/${organisatorId}`)
  }

  const handleNewOrganisatorInputChange = (field: string, value: string) => {
    setNewOrganisatorData(prev => ({
      ...prev,
      [field]: value
    }))
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="animate-pulse">
              <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
              <div className="space-y-6">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="bg-white rounded-lg shadow p-6">
                    <div className="h-6 bg-gray-200 rounded w-1/3 mb-4"></div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                        <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                      </div>
                      <div className="space-y-2">
                        <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                        <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                      </div>
                    </div>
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
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="bg-red-50 border border-red-200 rounded-md p-4">
              <div className="text-red-700">{error}</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!organisatie) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
          <div className="px-4 py-6 sm:px-0">
            <div className="bg-yellow-50 border border-yellow-200 rounded-md p-4">
              <div className="text-yellow-700">Geen organisatie gekoppeld aan uw account.</div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="mijn-organisatie" />
      
      <div className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          {/* Page Title */}
          <h1 className="text-3xl font-bold text-yellow-400 mb-8">
            {organisatie.bedrijfsnaam}
          </h1>

          <div className="space-y-8">
            {/* Organisatiegegevens */}
            <div className="bg-white rounded-lg shadow p-8 border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <h2 className="text-xl font-bold text-gray-800">Organisatiegegevens</h2>
                  {editingSection !== 'organisatiegegevens' && (
                    <button 
                      onClick={() => handleEditSection('organisatiegegevens')}
                      className="hover:opacity-80 transition-opacity"
                    >
                      <img src="/Edit-icon.png" alt="Bewerken" className="w-5 h-5" />
                    </button>
                  )}
                </div>
                {editingSection === 'organisatiegegevens' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white text-yellow-400 border border-yellow-400 px-4 py-2 rounded text-sm hover:bg-yellow-50 transition-colors"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded text-sm hover:bg-yellow-500 disabled:opacity-50 transition-colors"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Bedrijfsnaam</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.bedrijfsnaam || ''}
                        onChange={(e) => handleInputChange('bedrijfsnaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.bedrijfsnaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">E-mail adres</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="email"
                        value={editFormData.email || ''}
                        onChange={(e) => handleInputChange('email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.email}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Telefoon</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="tel"
                        value={editFormData.telefoon || ''}
                        onChange={(e) => handleInputChange('telefoon', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.telefoon || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Mobiel</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="tel"
                        value={editFormData.mobiel || ''}
                        onChange={(e) => handleInputChange('mobiel', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.mobiel || '-'}
                      </p>
                    )}
                  </div>
                </div>
                
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Adres</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.adres || ''}
                        onChange={(e) => handleInputChange('adres', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.adres}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Postcode</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.postcode || ''}
                        onChange={(e) => handleInputChange('postcode', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.postcode}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Plaats</p>
                    {editingSection === 'organisatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.plaats || ''}
                        onChange={(e) => handleInputChange('plaats', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.plaats}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Contactpersoon */}
            <div className="bg-white rounded-lg shadow p-8 border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <h2 className="text-xl font-bold text-gray-800">Contactpersoon</h2>
                  {editingSection !== 'contactpersoon' && (
                    <button 
                      onClick={() => handleEditSection('contactpersoon')}
                      className="hover:opacity-80 transition-opacity"
                    >
                      <img src="/Edit-icon.png" alt="Bewerken" className="w-5 h-5" />
                    </button>
                  )}
                </div>
                {editingSection === 'contactpersoon' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white text-yellow-400 border border-yellow-400 px-4 py-2 rounded text-sm hover:bg-yellow-50 transition-colors"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded text-sm hover:bg-yellow-500 disabled:opacity-50 transition-colors"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Voornaam</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="text"
                        value={editFormData.contact_voornaam || ''}
                        onChange={(e) => handleInputChange('contact_voornaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.contact_voornaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Achternaam</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="text"
                        value={editFormData.contact_achternaam || ''}
                        onChange={(e) => handleInputChange('contact_achternaam', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.contact_achternaam}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">Mobiel</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="tel"
                        value={editFormData.contact_mobiel || ''}
                        onChange={(e) => handleInputChange('contact_mobiel', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.contact_mobiel || '-'}
                      </p>
                    )}
                  </div>
                </div>
                
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">E-mailadres</p>
                    {editingSection === 'contactpersoon' ? (
                      <input
                        type="email"
                        value={editFormData.contact_email || ''}
                        onChange={(e) => handleInputChange('contact_email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.contact_email || '-'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Facturatiegegevens */}
            <div className="bg-white rounded-lg shadow p-8 border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center space-x-3">
                  <h2 className="text-xl font-bold text-gray-800">Facturatiegegevens</h2>
                  {editingSection !== 'facturatiegegevens' && (
                    <button 
                      onClick={() => handleEditSection('facturatiegegevens')}
                      className="hover:opacity-80 transition-opacity"
                    >
                      <img src="/Edit-icon.png" alt="Bewerken" className="w-5 h-5" />
                    </button>
                  )}
                </div>
                {editingSection === 'facturatiegegevens' && (
                  <div className="flex space-x-2">
                    <button
                      onClick={handleCancelEdit}
                      className="bg-white text-yellow-400 border border-yellow-400 px-4 py-2 rounded text-sm hover:bg-yellow-50 transition-colors"
                    >
                      Annuleer
                    </button>
                    <button
                      onClick={handleSaveSection}
                      disabled={saving}
                      className="bg-yellow-400 text-gray-800 px-4 py-2 rounded text-sm hover:bg-yellow-500 disabled:opacity-50 transition-colors"
                    >
                      {saving ? 'Opslaan...' : 'Opslaan'}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">IBAN</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.iban || ''}
                        onChange={(e) => handleInputChange('iban', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.iban || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">E-mail adres</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="email"
                        value={editFormData.facturatie_email || ''}
                        onChange={(e) => handleInputChange('facturatie_email', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.facturatie_email || '-'}
                      </p>
                    )}
                  </div>
                </div>
                
                <div className="space-y-6">
                  <div>
                    <p className="font-bold text-gray-800 mb-1">BTW-nummer</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.btw_nummer || ''}
                        onChange={(e) => handleInputChange('btw_nummer', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.btw_nummer || '-'}
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="font-bold text-gray-800 mb-1">KVK-nummer</p>
                    {editingSection === 'facturatiegegevens' ? (
                      <input
                        type="text"
                        value={editFormData.kvk_nummer || ''}
                        onChange={(e) => handleInputChange('kvk_nummer', e.target.value)}
                        className="w-full border-b border-dashed border-yellow-400 pb-1 bg-transparent focus:outline-none focus:border-yellow-500"
                      />
                    ) : (
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {organisatie.kvk_nummer || '-'}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Abonnementsplan */}
            <div className="bg-white rounded-lg shadow p-8 border border-gray-200">
              <h2 className="text-xl font-bold text-gray-800 mb-6">Abonnementsplan</h2>
              
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <p className="font-bold text-gray-800 mb-1">Huidig plan</p>
                  <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                    {subscriptionPlan ? subscriptionPlan.naam : (organisatie?.abonnementsplan ? 'Plan wordt geladen...' : 'Geen plan gevonden')}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-gray-800 mb-1">Startdatum</p>
                  <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                    {organizationSubscription?.start_datum ? formatDateOnly(organizationSubscription.start_datum) : (subscriptionPlan ? 'Niet beschikbaar' : '-')}
                  </p>
                </div>
                <div>
                  <p className="font-bold text-gray-800 mb-1">Einddatum</p>
                  <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                    {organizationSubscription?.eind_datum ? formatDateOnly(organizationSubscription.eind_datum) : (subscriptionPlan ? 'Niet beschikbaar' : '-')}
                  </p>
                </div>
              </div>
              
              {/* Plan Details */}
              {subscriptionPlan && (
                <div className="mt-8">
                  <h3 className="text-lg font-bold text-gray-800 mb-4">Plan details</h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="font-bold text-gray-800 mb-1">Maximum organisatoren</p>
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {subscriptionPlan.organisatoren === -1 ? 'Onbeperkt' : subscriptionPlan.organisatoren}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-gray-800 mb-1">Maximum actieve reizen</p>
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {subscriptionPlan.actieve_reizen === -1 ? 'Onbeperkt' : subscriptionPlan.actieve_reizen}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-gray-800 mb-1">E-mail support</p>
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {subscriptionPlan.email_support}
                      </p>
                    </div>
                    <div>
                      <p className="font-bold text-gray-800 mb-1">24/7 support</p>
                      <p className="text-gray-600 border-b border-dashed border-yellow-400 pb-1">
                        {subscriptionPlan.support_24_7 ? 'Ja' : 'Nee'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
              
              <div className="mt-6">
                <div className="text-orange-500 text-sm">
                  Wil je het huidige plan wijzigen? Neem contact op met jouw accountmanager.
                </div>
              </div>
            </div>

            {/* Organisator */}
            <div className="bg-white rounded-lg shadow p-8 border border-gray-200">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold text-gray-800">Organisatoren</h2>
                <button 
                  onClick={() => setShowAddOrganisator(true)}
                  className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-md font-semibold hover:bg-yellow-500 transition-colors"
                >
                  Toevoegen
                </button>
              </div>
              
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Voornaam
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Achternaam
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        E-mail adres
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Mobiel
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                        Actie
                      </th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {organisatoren.length > 0 ? (
                      organisatoren.map((organisator) => (
                        <tr key={organisator.id} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {organisator.voornaam || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {organisator.achternaam || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {organisator.email || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {organisator.mobiel || '-'}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              organisator.status === 'actief' 
                                ? 'bg-green-100 text-green-800' 
                                : 'bg-red-100 text-red-800'
                            }`}>
                              {organisator.status === 'actief' ? 'Actief' : 'Inactief'}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                            <button 
                              onClick={() => handleEditOrganisator(organisator.id)}
                              className="text-yellow-400 hover:text-yellow-600 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="px-6 py-4 text-center text-sm text-gray-500">
                          Geen organisatoren gevonden
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add Organisator Modal */}
      {showAddOrganisator && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">Nieuwe organisator toevoegen</h3>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Voornaam</label>
                  <input
                    type="text"
                    value={newOrganisatorData.voornaam}
                    onChange={(e) => handleNewOrganisatorInputChange('voornaam', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Achternaam</label>
                  <input
                    type="text"
                    value={newOrganisatorData.achternaam}
                    onChange={(e) => handleNewOrganisatorInputChange('achternaam', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">E-mail adres</label>
                  <input
                    type="email"
                    value={newOrganisatorData.email}
                    onChange={(e) => handleNewOrganisatorInputChange('email', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Telefoon</label>
                  <input
                    type="tel"
                    value={newOrganisatorData.telefoon}
                    onChange={(e) => handleNewOrganisatorInputChange('telefoon', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mobiel</label>
                  <input
                    type="tel"
                    value={newOrganisatorData.mobiel}
                    onChange={(e) => handleNewOrganisatorInputChange('mobiel', e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                </div>
              </div>
              
              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={() => setShowAddOrganisator(false)}
                  className="bg-white text-yellow-400 border border-yellow-400 px-4 py-2 rounded text-sm hover:bg-yellow-50 transition-colors"
                >
                  Annuleer
                </button>
                <button
                  onClick={handleAddOrganisator}
                  disabled={addingOrganisator}
                  className="bg-yellow-400 text-gray-800 px-4 py-2 rounded text-sm hover:bg-yellow-500 disabled:opacity-50 transition-colors"
                >
                  {addingOrganisator ? 'Toevoegen...' : 'Toevoegen'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
