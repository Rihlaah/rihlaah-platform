"use client"

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import { userService, organisatieService, subscriptionPlanService, organizationSubscriptionService, organisatorService } from '@/lib/database'
import { supabase } from '@/lib/supabaseClient'
import { createAuthUser } from '@/lib/authAdmin'
import type { Organisatie, UserWithOrganisatie, SubscriptionPlan, OrganizationSubscriptionWithDetails, Organisator } from '@/lib/types'

function MijnOrganisatiePageContent() {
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
  
  // Stripe Connect states
  const [stripeConnecting, setStripeConnecting] = useState(false)
  const [stripeAuthorizing, setStripeAuthorizing] = useState(false)
  
  // Edit states
  const [editingSection, setEditingSection] = useState<string | null>(null)
  const [editFormData, setEditFormData] = useState<any>({})
  const [saving, setSaving] = useState(false)
  
  // Simple organisator management states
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
            // Load organisatoren using the simple reload function
            await reloadOrganisatoren()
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

  // Simple function to reload organisatoren data
  const reloadOrganisatoren = async () => {
    if (!user?.organisatie_id) return
    
    try {
      console.log('Reloading organisatoren for organisatie:', user.organisatie_id)
      
      // Get access token for API call
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }
      
      const [organisatorenData, currentCount, limitsResponse] = await Promise.all([
        organisatorService.getByOrganisatieId(user.organisatie_id),
        organisatorService.getActiveCountByOrganisatieId(user.organisatie_id),
        fetch(`/api/subscription-plans/limits?organisatie_id=${user.organisatie_id}`, {
          headers: {
            'Authorization': `Bearer ${session.access_token}`
          }
        })
      ])
      
      let limits = null
      if (limitsResponse.ok) {
        const data = await limitsResponse.json()
        limits = data.limits
      }
      
      setOrganisatoren(organisatorenData)
      setOrganisatorLimit({
        current: currentCount,
        max: limits?.maxOrganisatoren ?? -1
      })
      
      console.log('Organisatoren reloaded:', organisatorenData.length, 'items')
    } catch (error) {
      console.error('Error reloading organisatoren:', error)
    }
  }

  // Reload organisatoren when user data is available
  useEffect(() => {
    if (user?.organisatie_id) {
      reloadOrganisatoren()
    }
  }, [user?.organisatie_id])

  // Reload organisatoren when reload parameter is present
  useEffect(() => {
    const reloadParam = searchParams.get('reload')
    if (reloadParam && user?.organisatie_id) {
      console.log('Reload parameter detected, refreshing organisatoren...')
      reloadOrganisatoren()
    }
  }, [searchParams, user?.organisatie_id])

  // Handle Stripe Connect callback
  useEffect(() => {
    const handleStripeCallback = async () => {
      // Check for Stripe callback parameters
      // Note: Account Links don't return a code, but we check for stripe_connect=success
      // If we need to verify the account, we can check the account status via API
      const stripeConnect = searchParams.get('stripe_connect')
      const code = searchParams.get('code') // Some flows might use this

      // If we have stripe_connect=success, reload the organisation data to check if stripe_account_id is now set
      if (stripeConnect === 'success') {
        setStripeAuthorizing(true)
        try {
          // Reload organisatie data to get updated stripe_account_id
          if (organisatie?.id) {
            const updatedOrganisatie = await organisatieService.getById(organisatie.id)
            setOrganisatie(updatedOrganisatie)
          }

          // Remove query parameters from URL
          router.replace('/dashboard/organisator/mijn-organisatie')
        } catch (error) {
          console.error('Error reloading organisation after Stripe callback:', error)
          setError('Er is een fout opgetreden bij het ophalen van de Stripe status')
        } finally {
          setStripeAuthorizing(false)
        }
      }

      // If we have a code parameter (OAuth flow), call the authorize API
      if (code) {
        setStripeAuthorizing(true)
        try {
          // Get access token for API call
          const { data: { session } } = await supabase.auth.getSession()
          if (!session?.access_token) {
            setError('Niet ingelogd')
            setStripeAuthorizing(false)
            return
          }

          const state = searchParams.get('state')

          // Call authorize API
          const response = await fetch('/api/organizer/stripe-connect/authorize', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${session.access_token}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              code,
              state: state || organisatie?.id
            })
          })

          if (!response.ok) {
            const errorData = await response.json()
            setError(errorData.error || 'Fout bij koppelen van Stripe account')
            setStripeAuthorizing(false)
            return
          }

          // Success - reload organisatie data to get updated stripe_account_id
          if (organisatie?.id) {
            const updatedOrganisatie = await organisatieService.getById(organisatie.id)
            setOrganisatie(updatedOrganisatie)
          }

          // Remove query parameters from URL
          router.replace('/dashboard/organisator/mijn-organisatie')
        } catch (error) {
          console.error('Error authorizing Stripe:', error)
          setError('Er is een fout opgetreden bij het koppelen van Stripe')
        } finally {
          setStripeAuthorizing(false)
        }
      }
    }

    handleStripeCallback()
  }, [searchParams, organisatie?.id, router])

  // Handle Stripe Connect button click
  const handleConnectStripe = async () => {
    if (!user?.organisatie_id) {
      setError('Geen organisatie gevonden')
      return
    }

    setStripeConnecting(true)
    try {
      // Get access token for API call
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        setError('Niet ingelogd')
        setStripeConnecting(false)
        return
      }

      // Call onboard-url API
      const response = await fetch('/api/organizer/stripe-connect/onboard-url', {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      })

      // Check if response is JSON
      const contentType = response.headers.get('content-type')
      if (!contentType || !contentType.includes('application/json')) {
        const text = await response.text()
        console.error('[Stripe Connect] Non-JSON response:', text.substring(0, 200))
        setError(`Server error (${response.status}): ${response.statusText}. Check console for details.`)
        setStripeConnecting(false)
        return
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        setError(errorData.error || 'Fout bij ophalen van Stripe onboarding URL')
        setStripeConnecting(false)
        return
      }

      const data = await response.json()
      
      // Redirect to Stripe onboarding URL
      if (data.url) {
        window.location.href = data.url
      } else {
        setError('Geen Stripe URL ontvangen')
        setStripeConnecting(false)
      }
    } catch (error) {
      console.error('Error connecting to Stripe:', error)
      setError('Er is een fout opgetreden bij het verbinden met Stripe')
      setStripeConnecting(false)
    }
  }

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
        btwNummer: editFormData.btw_nummer,
        facturatieEmail: editFormData.facturatie_email,
        kvkNummer: editFormData.kvk_nummer,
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
      // Check if we can add more organisatoren via API
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setError('Niet ingelogd')
        return
      }

      const response = await fetch(`/api/organisatoren/can-add?organisatie_id=${user.organisatie_id}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        }
      })

      if (!response.ok) {
        const errorData = await response.json()
        setError(errorData.error || 'Fout bij controleren van limiet')
        return
      }

      const canAdd = await response.json()
      if (!canAdd.canAdd) {
        setError(canAdd.reason || 'Het maximum aantal organisatoren voor dit abonnement is bereikt.')
        return
      }

      // Generate a random secure password for the auth user
      // This password will be replaced when the user activates their account
      const randomPassword = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '')
      
      // Create auth user first with random password
      const authUserId = await createAuthUser(newOrganisatorData.email, randomPassword)
      
      // Create the new organisator (skip limit check since we already checked via API)
      const newOrganisator = await organisatorService.createWithUser(
        user.organisatie_id,
        {
          voornaam: newOrganisatorData.voornaam,
          achternaam: newOrganisatorData.achternaam,
          email: newOrganisatorData.email,
          mobiel: newOrganisatorData.mobiel,
          status: newOrganisatorData.status
        },
        authUserId,
        user.id,
        true // true = skipLimitCheck
      )

      // Send activation email with Rihlaah branding
      try {
        const emailResponse = await fetch('/api/auth/send-organizer-activation', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: newOrganisatorData.email,
            firstName: newOrganisatorData.voornaam || 'Beste gebruiker',
          }),
        })

        if (!emailResponse.ok) {
          const errorData = await emailResponse.json()
          console.error('[handleAddOrganisator] Failed to send activation email:', errorData.error)
          // Don't fail the whole operation if email fails, but log it
        } else {
          console.log('[handleAddOrganisator] Activation email sent successfully')
        }
      } catch (emailError) {
        console.error('[handleAddOrganisator] Error sending activation email:', emailError)
        // Don't fail the whole operation if email fails
      }

      // Reload organisatoren data using simple function
      await reloadOrganisatoren()
      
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
                      <img src="/Edit_icon.png" alt="Bewerken" className="w-[25px] h-[30px]" />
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
                      <img src="/Edit_icon.png" alt="Bewerken" className="w-[25px] h-[30px]" />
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
                      <img src="/Edit_icon.png" alt="Bewerken" className="w-[25px] h-[30px]" />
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
              
              {/* Stripe Connect Section */}
              <div className="mt-8 pt-8 border-t border-gray-200">
                <h3 className="text-lg font-bold text-gray-800 mb-4">Stripe Connect</h3>
                
                {stripeAuthorizing ? (
                  <div className="flex items-center gap-3 p-4 bg-blue-50 rounded-lg">
                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-600"></div>
                    <p className="text-blue-700">Stripe account wordt gekoppeld...</p>
                  </div>
                ) : organisatie?.stripe_account_id ? (
                  <div className="flex items-center gap-3 p-4 bg-green-50 rounded-lg">
                    <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                    </svg>
                    <p className="text-green-700 font-medium">✅ Stripe Gekoppeld (Klaar voor boeking)</p>
                  </div>
                ) : (
                  <div className="flex items-center gap-4">
                    <p className="text-gray-600">Koppel uw Stripe account om betalingen te kunnen ontvangen.</p>
                    <button
                      onClick={handleConnectStripe}
                      disabled={stripeConnecting}
                      className="bg-yellow-400 text-gray-800 px-6 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                    >
                      {stripeConnecting ? 'Verbinden...' : 'Koppel met Stripe'}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="mt-6">
                <div className="text-yellow-400 text-sm">
                  Wil je het huidige plan wijzigen? Neem contact op met jouw accountmanager.
                </div>
              </div>
            </div>

            {/* Organisatoren - Simple Implementation */}
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 mt-8">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Organisatoren</h2>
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
                  disabled={!!(organisatorLimit && organisatorLimit.max !== null && organisatorLimit.max !== -1 && organisatorLimit.current >= organisatorLimit.max)}
                  className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Toevoegen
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

              {/* Error Message */}
              {error && (
                <div className="bg-red-50 border border-red-200 rounded-md p-4 mb-4">
                  <div className="text-red-700">{error}</div>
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
                        <th className="text-left py-3 px-4 text-gray-800 font-medium">Actie</th>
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
                              <img 
                                src="/Arrow_icon.png" 
                                alt="Navigate" 
                                className="w-[40px] h-[40px]"
                              />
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

export default function MijnOrganisatiePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="mijn-organisatie" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-6"></div>
            <div className="bg-white rounded-lg shadow p-6">
              <div className="h-64 bg-gray-200 rounded"></div>
            </div>
          </div>
        </div>
      </div>
    }>
      <MijnOrganisatiePageContent />
    </Suspense>
  )
}
