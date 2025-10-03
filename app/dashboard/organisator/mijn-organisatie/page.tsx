"use client"

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { userService, organisatieService, subscriptionPlanService, organizationSubscriptionService, organisatorService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import { createAuthUser } from '@/lib/authAdmin'
import type { Organisatie, UserWithOrganisatie, SubscriptionPlan, OrganizationSubscriptionWithDetails, Organisator } from '@/lib/types'

export default function MijnOrganisatiePage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [user, setUser] = useState<UserWithOrganisatie | null>(null)
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null)
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan | null>(null)
  const [organizationSubscription, setOrganizationSubscription] = useState<OrganizationSubscriptionWithDetails | null>(null)
  const [organisatoren, setOrganisatoren] = useState<Organisator[]>([])
  const [organisatorLimit, setOrganisatorLimit] = useState<{current: number, max: number | null} | null>(null)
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
    mobiel: '',
    status: 'actief'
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

            // Load organisator limit
            try {
              const currentCount = await organisatorService.getActiveCountByOrganisatieId(userData.organisatie_id)
              const limits = await subscriptionPlanService.getLimitsForOrganisatie(userData.organisatie_id)
              
              setOrganisatorLimit({
                current: currentCount,
                max: limits?.maxOrganisatoren || null
              })
            } catch (limitError) {
              console.error('MijnOrganisatiePage: Error loading organisator limit:', limitError)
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

  // Reload data when page becomes visible (e.g., when returning from edit page)
  useEffect(() => {
    const handleFocus = () => {
      if (user?.organisatie_id) {
        // Reload organisatoren when window gets focus
        const reloadOrganisatoren = async () => {
          try {
            console.log('Reloading organisatoren due to window focus')
            const organisatorenData = await organisatorService.getByOrganisatieId(user.organisatie_id)
            setOrganisatoren(organisatorenData)
          } catch (error) {
            console.error('Error reloading organisatoren:', error)
          }
        }
        reloadOrganisatoren()
      }
    }

    const handleVisibilityChange = () => {
      if (!document.hidden && user?.organisatie_id) {
        // Reload organisatoren when page becomes visible
        const reloadOrganisatoren = async () => {
          try {
            console.log('Reloading organisatoren due to visibility change')
            const organisatorenData = await organisatorService.getByOrganisatieId(user.organisatie_id)
            setOrganisatoren(organisatorenData)
          } catch (error) {
            console.error('Error reloading organisatoren:', error)
          }
        }
        reloadOrganisatoren()
      }
    }

    // Listen to both window focus and visibility change
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    
    return () => {
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [user?.organisatie_id])

  // Reload organisatoren when reload parameter is present
  useEffect(() => {
    const reloadParam = searchParams.get('reload')
    if (reloadParam === 'true' && user?.organisatie_id) {
      const reloadOrganisatoren = async () => {
        try {
          console.log('Reloading organisatoren due to reload parameter')
          const organisatorenData = await organisatorService.getByOrganisatieId(user.organisatie_id)
          setOrganisatoren(organisatorenData)
          
          // Remove the reload parameter from URL
          const newUrl = new URL(window.location.href)
          newUrl.searchParams.delete('reload')
          window.history.replaceState({}, '', newUrl.toString())
        } catch (error) {
          console.error('Error reloading organisatoren:', error)
        }
      }
      reloadOrganisatoren()
    }
  }, [searchParams, user?.organisatie_id])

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
      if (!canAdd.canAdd) {
        setError(canAdd.reason || 'Het maximum aantal organisatoren voor dit abonnement is bereikt.')
        return
      }

      // Create auth user first
      const authUserId = await createAuthUser(newOrganisatorData.email)
      
      // Create the new organisator
      const newOrganisator = await organisatorService.createWithUser(user.organisatie_id, {
        voornaam: newOrganisatorData.voornaam,
        achternaam: newOrganisatorData.achternaam,
        email: newOrganisatorData.email,
        mobiel: newOrganisatorData.mobiel,
        status: newOrganisatorData.status,
        organisatie_id: user.organisatie_id
      }, authUserId)

      // Reload organisatoren list and limit
      const organisatorenData = await organisatorService.getByOrganisatieId(user.organisatie_id)
      setOrganisatoren(organisatorenData)
      
      const currentCount = await organisatorService.getActiveCountByOrganisatieId(user.organisatie_id)
      const limits = await subscriptionPlanService.getLimitsForOrganisatie(user.organisatie_id)
      
      setOrganisatorLimit({
        current: currentCount,
        max: limits?.maxOrganisatoren || null
      })
      
      // Reset form and close modal
      setNewOrganisatorData({
        voornaam: '',
        achternaam: '',
        email: '',
        mobiel: '',
        status: 'actief'
      })
      setShowAddOrganisator(false)
    } catch (error) {
      console.error('Error adding organisator:', error)
      console.error('Error type:', typeof error)
      console.error('Error message:', error instanceof Error ? error.message : 'No message')
      console.error('Error stack:', error instanceof Error ? error.stack : 'No stack')
      
      // Handle different types of errors
      let errorMessage = 'Er is een onbekende fout opgetreden bij het toevoegen van de organisator'
      
      if (error instanceof Error) {
        errorMessage = error.message
      } else if (error && typeof error === 'object') {
        // Handle Supabase errors or other object errors
        if ('message' in error) {
          errorMessage = String(error.message)
        } else if ('error' in error) {
          errorMessage = String(error.error)
        } else {
          // Try to stringify the error object for debugging
          errorMessage = `Database error: ${JSON.stringify(error)}`
        }
      }
      
      // Check if it's a limit error
      if (errorMessage.includes('abonnementsplan') || errorMessage.includes('limiet')) {
        setError(errorMessage)
      } else {
        setError(errorMessage)
      }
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

            {/* Organisatoren */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 mt-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Organisator</h2>
                  {organisatorLimit && (
                    <p className="text-sm text-gray-600 mt-1">
                      {organisatorLimit.max === -1 
                        ? `Actieve organisatoren: ${organisatorLimit.current} (onbeperkt)`
                        : `Actieve organisatoren: ${organisatorLimit.current}/${organisatorLimit.max}`
                      }
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setShowAddOrganisator(!showAddOrganisator)}
                  disabled={organisatorLimit && organisatorLimit.max !== -1 && organisatorLimit.current >= organisatorLimit.max}
                  className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors flex items-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
                      value={newOrganisatorData.voornaam}
                      onChange={(e) => handleNewOrganisatorInputChange('voornaam', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                    <input
                      type="text"
                      placeholder="Achternaam"
                      value={newOrganisatorData.achternaam}
                      onChange={(e) => handleNewOrganisatorInputChange('achternaam', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                    <input
                      type="email"
                      placeholder="E-mail"
                      value={newOrganisatorData.email}
                      onChange={(e) => handleNewOrganisatorInputChange('email', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                    <input
                      type="tel"
                      placeholder="Mobiel"
                      value={newOrganisatorData.mobiel}
                      onChange={(e) => handleNewOrganisatorInputChange('mobiel', e.target.value)}
                      className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400"
                    />
                    <select
                      value={newOrganisatorData.status}
                      onChange={(e) => handleNewOrganisatorInputChange('status', e.target.value)}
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
                      disabled={addingOrganisator || !newOrganisatorData.voornaam || !newOrganisatorData.achternaam || !newOrganisatorData.email}
                      className="px-4 py-2 bg-yellow-400 text-white rounded-md hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {addingOrganisator ? "Toevoegen..." : "Toevoegen"}
                    </button>
                  </div>
                </div>
              )}

              {/* Organisatoren Table */}
              {organisatoren.length > 0 ? (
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
                      {organisatoren.map((organisator) => (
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
                              onClick={() => handleEditOrganisator(organisator.id)}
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
                  Geen organisatoren gevonden
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}
