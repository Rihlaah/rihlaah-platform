"use client"

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import AdminHeader from '@/components/ui/AdminHeader'
import { organizationSubscriptionService, subscriptionPlanService } from '@/lib/database'
import type { OrganizationSubscriptionWithDetails, OrganizationSubscriptionFormData, SubscriptionPlan } from '@/lib/types'

export default function AbonnementProfielPage() {
  const router = useRouter()
  const params = useParams()
  const subscriptionId = params.id as string

  const [subscription, setSubscription] = useState<OrganizationSubscriptionWithDetails | null>(null)
  const [plans, setPlans] = useState<SubscriptionPlan[]>([])
  const [formData, setFormData] = useState<OrganizationSubscriptionFormData>({
    plan_id: '',
    start_datum: '',
    eind_datum: '',
    status: 'actief',
    custom_price_per_pax: null
  })
  // Use string value for custom_price_per_pax input to allow clearing
  const [customPricePerPaxInput, setCustomPricePerPaxInput] = useState<string>('')
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  useEffect(() => {
    const loadData = async () => {
      if (!subscriptionId) return
      
      try {
        setLoading(true)
        setError("")
        
        console.log('Loading subscription:', subscriptionId)
        
        // Load subscription and plans in parallel
        const [subscriptionData, plansData] = await Promise.all([
          organizationSubscriptionService.getById(subscriptionId),
          subscriptionPlanService.getAll()
        ])
        
        setSubscription(subscriptionData)
        setPlans(plansData)
        setFormData({
          plan_id: subscriptionData.plan_id,
          start_datum: subscriptionData.start_datum,
          eind_datum: subscriptionData.eind_datum,
          status: subscriptionData.status,
          custom_price_per_pax: subscriptionData.custom_price_per_pax
        })
        setCustomPricePerPaxInput(subscriptionData.custom_price_per_pax?.toString() || '')
      } catch (err) {
        console.error('Error loading subscription:', err)
        setError('Er is een fout opgetreden bij het laden van het abonnement.')
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [subscriptionId])

  const handleSave = async () => {
    if (!subscription) return

    try {
      setSaving(true)
      setError("")
      setSuccess("")
      
      // Convert custom_price_per_pax input to number or null
      const customPricePerPax = customPricePerPaxInput.trim() === '' 
        ? null 
        : parseFloat(customPricePerPaxInput) || null
      
      if (customPricePerPax !== null && customPricePerPax < 0) {
        setError('Prijs per pelgrim (Override) moet een positief getal zijn of leeg blijven.')
        setSaving(false)
        return
      }

      const submitData: OrganizationSubscriptionFormData = {
        ...formData,
        custom_price_per_pax: customPricePerPax
      }
      
      console.log('Saving subscription:', submitData)
      await organizationSubscriptionService.update(subscription.id, submitData)
      
      // Reload subscription data
      const updatedSubscription = await organizationSubscriptionService.getById(subscription.id)
      setSubscription(updatedSubscription)
      setEditing(false)
      setSuccess("Abonnement succesvol bijgewerkt.")
    } catch (err) {
      console.error('Error saving subscription:', err)
      setError('Er is een fout opgetreden bij het opslaan van het abonnement.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (subscription) {
      setFormData({
        plan_id: subscription.plan_id,
        start_datum: subscription.start_datum,
        eind_datum: subscription.eind_datum,
        status: subscription.status,
        custom_price_per_pax: subscription.custom_price_per_pax
      })
      setCustomPricePerPaxInput(subscription.custom_price_per_pax?.toString() || '')
    }
    setEditing(false)
    setError("")
    setSuccess("")
  }

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    })
  }

  const formatDateForInput = (dateString: string) => {
    return new Date(dateString).toISOString().split('T')[0]
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="abonnement-profiel" />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-8"></div>
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <div className="space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-4 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!subscription) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="abonnement-profiel" />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Abonnement niet gevonden</h1>
            <p className="text-gray-600 mb-8">Het opgevraagde abonnement kon niet worden gevonden.</p>
            <button
              onClick={() => router.push('/dashboard/admin/abonnementen')}
              className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
            >
              Terug naar abonnementen
            </button>
          </div>
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="abonnement-profiel" />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <button
            onClick={() => router.push('/dashboard/admin/abonnementen')}
            className="text-gray-600 hover:text-gray-800 transition-colors mb-4"
          >
            ← Terug naar abonnementen
          </button>
          <h1 className="text-3xl font-bold text-gray-900">{subscription.organisatie?.bedrijfsnaam || 'Onbekende organisatie'}</h1>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        {success && (
          <div className="mb-6 bg-green-50 border border-green-200 text-green-600 px-4 py-3 rounded-md">
            {success}
          </div>
        )}

        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          {editing ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Plan</label>
                  <select
                    value={formData.plan_id}
                    onChange={(e) => setFormData({ ...formData, plan_id: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="">Selecteer een plan</option>
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.naam} - €{plan.prijs.toFixed(0)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  >
                    <option value="actief">Actief</option>
                    <option value="inactief">Inactief</option>
                    <option value="verlopen">Verlopen</option>
                    <option value="geannuleerd">Geannuleerd</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Startdatum</label>
                  <input
                    type="date"
                    value={formatDateForInput(formData.start_datum)}
                    onChange={(e) => setFormData({ ...formData, start_datum: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Einddatum</label>
                  <input
                    type="date"
                    value={formatDateForInput(formData.eind_datum)}
                    onChange={(e) => setFormData({ ...formData, eind_datum: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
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
              <div className="flex space-x-3">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Opslaan...' : 'Opslaan'}
                </button>
                <button
                  onClick={handleCancel}
                  className="bg-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-400 transition-colors"
                >
                  Annuleren
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Organisatie</label>
                  <p className="text-gray-900">{subscription.organisatie?.bedrijfsnaam || 'Onbekend'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Huidig plan</label>
                  <p className="text-gray-900">{subscription.plan?.naam || 'Onbekend'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Startdatum</label>
                  <p className="text-gray-900">{formatDate(subscription.start_datum)}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Einddatum</label>
                  <p className="text-gray-900">{formatDate(subscription.eind_datum)}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Status</label>
                  <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                    subscription.status === 'actief' 
                      ? 'bg-green-100 text-green-800' 
                      : subscription.status === 'verlopen'
                      ? 'bg-red-100 text-red-800'
                      : subscription.status === 'geannuleerd'
                      ? 'bg-gray-100 text-gray-800'
                      : 'bg-yellow-100 text-yellow-800'
                  }`}>
                    {subscription.status.charAt(0).toUpperCase() + subscription.status.slice(1)}
                  </span>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Prijs per pelgrim</label>
                  <p className="text-gray-900">
                    {subscription.custom_price_per_pax !== null 
                      ? `€${subscription.custom_price_per_pax.toFixed(2)} (Override)`
                      : subscription.plan?.price_per_pax !== undefined
                      ? `€${subscription.plan.price_per_pax.toFixed(2)} (Standaard)`
                      : 'Niet ingesteld'}
                  </p>
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => setEditing(true)}
                  className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                >
                  Bewerken
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
