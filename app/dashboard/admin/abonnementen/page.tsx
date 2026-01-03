"use client"

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import AdminHeader from '@/components/ui/AdminHeader'
import { subscriptionPlanService, organizationSubscriptionService } from '@/lib/database'
import type { SubscriptionPlan, OrganizationSubscriptionWithDetails, OrganizationWithSubscription, OrganizationSubscriptionFormData } from '@/lib/types'

export default function AbonnementenPage() {
  const router = useRouter()
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [organizations, setOrganizations] = useState<OrganizationWithSubscription[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  
  // Modal state
  const [showModal, setShowModal] = useState(false)
  const [selectedOrganization, setSelectedOrganization] = useState<OrganizationWithSubscription | null>(null)
  const [modalFormData, setModalFormData] = useState<OrganizationSubscriptionFormData>({
    plan_id: '',
    start_datum: '',
    eind_datum: '',
    status: 'actief',
    custom_price_per_pax: null
  })
  // Use string value for custom_price_per_pax input to allow clearing
  const [customPricePerPaxInput, setCustomPricePerPaxInput] = useState<string>('')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState("")
  const [modalSuccess, setModalSuccess] = useState("")

  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true)
        setError("")
        
        console.log('Loading subscription data...')
        
        // Load subscription plans
        const plansData = await subscriptionPlanService.getAll()
        console.log('Plans loaded:', plansData)
        setPlans(plansData)
        
        // Load organizations with subscriptions
        const organizationsData = await organizationSubscriptionService.getAllOrganizationsWithSubscriptions()
        console.log('Organizations with subscriptions loaded:', organizationsData)
        setOrganizations(organizationsData)
        
      } catch (err) {
        console.error('Error loading subscription data:', err)
        setError('Er is een fout opgetreden bij het laden van de abonnementsgegevens.')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [])

  const formatPrice = (price: number) => {
    return `€${price.toFixed(0)}`
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const formatOrganisatoren = (count: number) => {
    return count === -1 ? 'Onbeperkt' : count.toString()
  }

  const formatActieveReizen = (count: number) => {
    return count === -1 ? 'Onbeperkt' : count.toString()
  }

  const openModal = (organization: OrganizationWithSubscription) => {
    setSelectedOrganization(organization)
    setModalFormData({
      plan_id: organization.subscription?.plan_id || '',
      start_datum: organization.subscription?.start_datum || '',
      eind_datum: organization.subscription?.eind_datum || '',
      status: organization.subscription?.status || 'actief',
      custom_price_per_pax: organization.subscription?.custom_price_per_pax || null
    })
    setCustomPricePerPaxInput(organization.subscription?.custom_price_per_pax?.toString() || '')
    setModalError("")
    setModalSuccess("")
    setShowModal(true)
  }

  const closeModal = () => {
    setShowModal(false)
    setSelectedOrganization(null)
    setCustomPricePerPaxInput('')
    setModalError("")
    setModalSuccess("")
  }

         const handleModalSave = async () => {
           if (!selectedOrganization) return

           try {
             setSaving(true)
             setModalError("")
             setModalSuccess("")

             // Convert custom_price_per_pax input to number or null
             const customPricePerPax = customPricePerPaxInput.trim() === '' 
               ? null 
               : parseFloat(customPricePerPaxInput) || null
             
             if (customPricePerPax !== null && customPricePerPax < 0) {
               setModalError('Prijs per pelgrim (Override) moet een positief getal zijn of leeg blijven.')
               setSaving(false)
               return
             }

             const submitData: OrganizationSubscriptionFormData = {
               ...modalFormData,
               custom_price_per_pax: customPricePerPax
             }

             let enforcementResult = null

             if (selectedOrganization.subscription) {
               // Update existing subscription
               const result = await organizationSubscriptionService.update(selectedOrganization.subscription.id, submitData) as any
               enforcementResult = result.enforcementResult
             } else {
               // Check if subscription already exists for this organization and plan
               const existingSubscription = await organizationSubscriptionService.getByOrganisatieId(selectedOrganization.organisatie.id)
               
               if (existingSubscription && existingSubscription.plan_id === submitData.plan_id && existingSubscription.start_datum === submitData.start_datum) {
                 // Update existing subscription instead of creating new one
                 const result = await organizationSubscriptionService.update(existingSubscription.id, submitData) as any
                 enforcementResult = result.enforcementResult
               } else {
                 // Create new subscription
                 await organizationSubscriptionService.create(submitData, selectedOrganization.organisatie.id)
               }
             }

             // Reload data
             const organizationsData = await organizationSubscriptionService.getAllOrganizationsWithSubscriptions()
             setOrganizations(organizationsData)
             
             // Show success message with enforcement info if applicable
             let successMessage = "Abonnement succesvol bijgewerkt."
             if (enforcementResult && enforcementResult.deactivated > 0) {
               successMessage += ` ${enforcementResult.message}`
             }
             
             setModalSuccess(successMessage)
             setTimeout(() => {
               closeModal()
             }, 3000) // Give more time to read the enforcement message
           } catch (err) {
             console.error('Error saving subscription:', err)
             setModalError('Er is een fout opgetreden bij het opslaan van het abonnement.')
           } finally {
             setSaving(false)
           }
         }

  const formatDateForInput = (dateString: string) => {
    return new Date(dateString).toISOString().split('T')[0]
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="abonnementen" />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-8"></div>
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200 mb-8">
              <div className="h-6 bg-gray-200 rounded w-32 mb-4"></div>
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-4 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnementen" />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        {/* Plannen Section */}
        <div className="mb-12">
          <div className="flex justify-between items-center mb-8">
            <h1 className="text-3xl font-bold text-gray-900">Plannen</h1>
            <button
              onClick={() => router.push('/dashboard/admin/abonnementen/plan/nieuw')}
              className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
            >
              Nieuw plan
            </button>
          </div>
          
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Naam
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Prijs
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Prijs per pelgrim
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Organisatoren
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Actieve reizen
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      E-mail support
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      24/7 support
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {plans.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-12 text-center text-gray-500">
                        <div className="flex flex-col items-center">
                          <svg className="w-12 h-12 text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          <p className="text-lg font-medium mb-2">Geen plannen gevonden</p>
                          <p className="text-sm">Er zijn nog geen abonnementsplannen aangemaakt.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    plans.map((plan) => (
                      <tr key={plan.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {plan.naam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {formatPrice(plan.prijs)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          €{plan.price_per_pax?.toFixed(2) || '0.00'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {formatOrganisatoren(plan.organisatoren)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {formatActieveReizen(plan.actieve_reizen)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {plan.email_support}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {plan.support_24_7 ? 'Ja' : 'Nee'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => router.push(`/dashboard/admin/abonnementen/plan/${plan.id}`)}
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Abonnementsbeheer voor organisaties Section */}
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-8">Abonnementsbeheer voor organisaties</h1>
          
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Bedrijfsnaam
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Huidig plan
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Prijs per pelgrim
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Startdatum
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Einddatum
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-base font-medium text-gray-500 uppercase tracking-wider">
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {organizations.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-gray-500">
                        <div className="flex flex-col items-center">
                          <svg className="w-12 h-12 text-gray-300 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                          </svg>
                          <p className="text-lg font-medium mb-2">Geen organisaties gevonden</p>
                          <p className="text-sm">Er zijn nog geen organisaties aangemaakt.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    organizations.map((orgData) => (
                      <tr key={orgData.organisatie.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                          {orgData.organisatie.bedrijfsnaam}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {orgData.subscription?.plan?.naam || 'Geen abonnement'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {orgData.subscription?.plan ? (
                            <>
                              {orgData.subscription.custom_price_per_pax !== null ? (
                                <>
                                  €{orgData.subscription.custom_price_per_pax.toFixed(2)}
                                  <span className="ml-1 text-xs text-gray-500">(Override)</span>
                                </>
                              ) : (
                                <>€{orgData.subscription.plan.price_per_pax.toFixed(2)}</>
                              )}
                            </>
                          ) : (
                            '-'
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {orgData.subscription ? formatDate(orgData.subscription.start_datum) : '-'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {orgData.subscription ? formatDate(orgData.subscription.eind_datum) : '-'}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {orgData.subscription ? (
                            <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                              orgData.subscription.status === 'actief' 
                                ? 'bg-green-100 text-green-800' 
                                : orgData.subscription.status === 'verlopen'
                                ? 'bg-red-100 text-red-800'
                                : orgData.subscription.status === 'geannuleerd'
                                ? 'bg-gray-100 text-gray-800'
                                : 'bg-yellow-100 text-yellow-800'
                            }`}>
                              {orgData.subscription.status.charAt(0).toUpperCase() + orgData.subscription.status.slice(1)}
                            </span>
                          ) : (
                            <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-gray-100 text-gray-800">
                              Geen abonnement
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <button
                            onClick={() => openModal(orgData)}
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
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </main>

      {/* Modal */}
      {showModal && selectedOrganization && (
        <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
          <div className="relative top-20 mx-auto p-5 border w-96 shadow-lg rounded-md bg-white">
            <div className="mt-3">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                {selectedOrganization.organisatie.bedrijfsnaam}
              </h3>
              
              {modalError && (
                <div className="mb-4 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md text-sm">
                  {modalError}
                </div>
              )}

              {modalSuccess && (
                <div className="mb-4 bg-green-50 border border-green-200 text-green-600 px-4 py-3 rounded-md text-sm">
                  {modalSuccess}
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Plan</label>
                  <div className="space-y-2">
                    {plans.map((plan) => (
                      <label key={plan.id} className="flex items-center">
                        <input
                          type="radio"
                          name="plan"
                          value={plan.id}
                          checked={modalFormData.plan_id === plan.id}
                          onChange={(e) => setModalFormData({ ...modalFormData, plan_id: e.target.value })}
                          className="mr-2"
                        />
                        <span className="text-sm">{plan.naam}</span>
                      </label>
                    ))}
                  </div>
                </div>

                       <div>
                         <label className="block text-sm font-medium text-gray-700 mb-2">Startdatum</label>
                         <input
                           type="date"
                           value={modalFormData.start_datum ? formatDateForInput(modalFormData.start_datum) : ''}
                           onChange={(e) => {
                             const startDate = e.target.value
                             if (startDate) {
                               // Calculate end date (1 year later)
                               const start = new Date(startDate)
                               const end = new Date(start)
                               end.setFullYear(end.getFullYear() + 1)
                               
                               setModalFormData({ 
                                 ...modalFormData, 
                                 start_datum: startDate,
                                 eind_datum: end.toISOString().split('T')[0]
                               })
                             } else {
                               setModalFormData({ ...modalFormData, start_datum: startDate })
                             }
                           }}
                           className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                         />
                       </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Einddatum</label>
                  <input
                    type="date"
                    value={modalFormData.eind_datum ? formatDateForInput(modalFormData.eind_datum) : ''}
                    onChange={(e) => setModalFormData({ ...modalFormData, eind_datum: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                  <select
                    value={modalFormData.status}
                    onChange={(e) => setModalFormData({ ...modalFormData, status: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="verlopen">Verlopen</option>
                    <option value="geannuleerd">Geannuleerd</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Prijs per pelgrim (Override) (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={customPricePerPaxInput}
                    onChange={(e) => setCustomPricePerPaxInput(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    placeholder="Laat leeg om de standaard plan-prijs te gebruiken"
                  />
                  <p className="text-xs text-gray-500 mt-1">Laat leeg om de standaard plan-prijs te gebruiken</p>
                </div>
              </div>

              <div className="flex justify-end space-x-3 mt-6">
                <button
                  onClick={closeModal}
                  className="bg-gray-300 text-gray-700 px-4 py-2 rounded-md hover:bg-gray-400 transition-colors"
                >
                  Annuleren
                </button>
                <button
                  onClick={handleModalSave}
                  disabled={saving}
                  className="bg-yellow-400 text-white px-4 py-2 rounded-md hover:bg-yellow-500 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Opslaan...' : 'Opslaan'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
