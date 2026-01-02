"use client"

import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import AdminHeader from '@/components/ui/AdminHeader'
import StandardModal from '@/components/ui/StandardModal'
import { subscriptionPlanService } from '@/lib/database'
import type { SubscriptionPlan, SubscriptionPlanFormData } from '@/lib/types'

export default function PlanProfielPage() {
  const router = useRouter()
  const params = useParams()
  const planId = params.id as string

  const [plan, setPlan] = useState<SubscriptionPlan | null>(null)
  const [formData, setFormData] = useState<SubscriptionPlanFormData>({
    naam: '',
    prijs: 0,
    price_per_pax: 0,
    organisatoren: 1,
    actieve_reizen: 1,
    email_support: '',
    support_24_7: false
  })
  const [editing, setEditing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const [showLimitModal, setShowLimitModal] = useState(false)
  const [conflictingOrganisations, setConflictingOrganisations] = useState<Array<{ organisatieId: string; bedrijfsnaam: string; actieveReizen: number }>>([])

  useEffect(() => {
    const loadPlan = async () => {
      if (!planId) return
      
      try {
        setLoading(true)
        setError("")
        
        console.log('Loading plan:', planId)
        const data = await subscriptionPlanService.getById(planId)
        setPlan(data)
        setFormData({
          naam: data.naam,
          prijs: data.prijs,
          price_per_pax: data.price_per_pax || 0,
          organisatoren: data.organisatoren,
          actieve_reizen: data.actieve_reizen,
          email_support: data.email_support,
          support_24_7: data.support_24_7
        })
      } catch (err) {
        console.error('Error loading plan:', err)
        setError('Er is een fout opgetreden bij het laden van het plan.')
      } finally {
        setLoading(false)
      }
    }

    loadPlan()
  }, [planId])

  const handleSave = async () => {
    if (!plan) return

    try {
      setSaving(true)
      setError("")
      setSuccess("")
      
      console.log('Saving plan:', formData)
      
      // Get access token from Supabase session
      const { supabase } = await import('@/lib/supabaseClient')
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }
      
      // Use API route instead of direct service call for proper admin access
      const response = await fetch(`/api/subscription-plans/${plan.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify(formData),
      })
      
      if (!response.ok) {
        const errorData = await response.json()
        
        // Check if it's the trip limit reduction error
        if (errorData.error === 'TRIP_LIMIT_REDUCTION_BLOCKED' && errorData.conflictingOrganisations) {
          setConflictingOrganisations(errorData.conflictingOrganisations)
          setShowLimitModal(true)
          setError("")
          return
        }
        
        throw new Error(errorData.message || 'Er is een fout opgetreden bij het opslaan van het plan.')
      }
      
      const updatedPlan = await response.json()
      
      // Reload plan data
      const reloadedPlan = await subscriptionPlanService.getById(plan.id)
      setPlan(reloadedPlan)
      setEditing(false)
      setSuccess("Plan succesvol bijgewerkt.")
    } catch (err: any) {
      console.error('Error saving plan:', err)
      setError(err.message || 'Er is een fout opgetreden bij het opslaan van het plan.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (plan) {
      setFormData({
        naam: plan.naam,
        prijs: plan.prijs,
        price_per_pax: plan.price_per_pax || 0,
        organisatoren: plan.organisatoren,
        actieve_reizen: plan.actieve_reizen,
        email_support: plan.email_support,
        support_24_7: plan.support_24_7
      })
    }
    setEditing(false)
    setError("")
    setSuccess("")
  }

  const handleDelete = async () => {
    if (!plan) return
    
    if (!confirm('Weet je zeker dat je dit plan wilt verwijderen? Deze actie kan niet ongedaan worden gemaakt.')) {
      return
    }

    try {
      setSaving(true)
      setError("")
      
      console.log('Deleting plan:', plan.id)
      await subscriptionPlanService.delete(plan.id)
      
      // Redirect to plans list
      router.push('/dashboard/admin/abonnementen')
    } catch (err) {
      console.error('Error deleting plan:', err)
      setError('Er is een fout opgetreden bij het verwijderen van het plan.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="plan-profiel" />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-48 mb-8"></div>
            <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
              <div className="space-y-4">
                {[1, 2, 3, 4, 5, 6].map((i) => (
                  <div key={i} className="h-4 bg-gray-200 rounded"></div>
                ))}
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!plan) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="plan-profiel" />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-4">Plan niet gevonden</h1>
            <p className="text-gray-600 mb-8">Het opgevraagde plan kon niet worden gevonden.</p>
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
      <AdminHeader currentPage="plan-profiel" />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">{plan.naam}</h1>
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Naam</label>
                  <input
                    type="text"
                    value={formData.naam}
                    onChange={(e) => setFormData({ ...formData, naam: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Prijs (€)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.prijs}
                    onChange={(e) => setFormData({ ...formData, prijs: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Prijs per pelgrim (€) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={formData.price_per_pax}
                    onChange={(e) => {
                      const value = parseFloat(e.target.value) || 0
                      if (value >= 0) {
                        setFormData({ ...formData, price_per_pax: value })
                      }
                    }}
                    required
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                    placeholder="0.00"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Organisatoren (-1 voor onbeperkt)</label>
                  <input
                    type="number"
                    min="-1"
                    value={formData.organisatoren}
                    onChange={(e) => {
                      const value = parseInt(e.target.value)
                      setFormData({ ...formData, organisatoren: isNaN(value) ? -1 : value })
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Actieve reizen (-1 voor onbeperkt)</label>
                  <input
                    type="number"
                    min="-1"
                    value={formData.actieve_reizen}
                    onChange={(e) => {
                      const value = parseInt(e.target.value)
                      setFormData({ ...formData, actieve_reizen: isNaN(value) ? -1 : value })
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">E-mail support</label>
                  <input
                    type="text"
                    value={formData.email_support}
                    onChange={(e) => setFormData({ ...formData, email_support: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">24/7 Support</label>
                  <div className="flex items-center space-x-4">
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="support_24_7"
                        checked={formData.support_24_7 === true}
                        onChange={() => setFormData({ ...formData, support_24_7: true })}
                        className="mr-2"
                      />
                      Ja
                    </label>
                    <label className="flex items-center">
                      <input
                        type="radio"
                        name="support_24_7"
                        checked={formData.support_24_7 === false}
                        onChange={() => setFormData({ ...formData, support_24_7: false })}
                        className="mr-2"
                      />
                      Nee
                    </label>
                  </div>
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
                  <label className="block text-sm font-medium text-gray-500 mb-1">Naam</label>
                  <p className="text-gray-900">{plan.naam}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Prijs</label>
                  <p className="text-gray-900">€{plan.prijs.toFixed(0)}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Prijs per pelgrim</label>
                  <p className="text-gray-900">€{plan.price_per_pax?.toFixed(2) || '0.00'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Organisatoren</label>
                  <p className="text-gray-900">{plan.organisatoren === -1 ? 'Onbeperkt' : plan.organisatoren}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">Actieve reizen</label>
                  <p className="text-gray-900">{plan.actieve_reizen === -1 ? 'Onbeperkt' : plan.actieve_reizen}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">E-mail support</label>
                  <p className="text-gray-900">{plan.email_support}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">24/7 Support</label>
                  <p className="text-gray-900">{plan.support_24_7 ? 'Ja' : 'Nee'}</p>
                </div>
              </div>
              <div className="flex space-x-3">
                <button
                  onClick={() => setEditing(true)}
                  className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
                >
                  Bewerken
                </button>
                <button
                  onClick={handleDelete}
                  disabled={saving}
                  className="bg-red-500 text-white px-4 py-2 rounded-lg hover:bg-red-600 transition-colors disabled:opacity-50"
                >
                  {saving ? 'Verwijderen...' : 'Verwijderen'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Trip Limit Reduction Modal */}
      <StandardModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        title="Maximum aantal reizen wijzigen niet mogelijk"
      >
        <div className="space-y-4">
          <p className="text-center text-gray-600">
            Maximum aantal reizen wijzigen voor dit plan is niet mogelijk. Onderstaande organisaties met dit abonnementsplan hebben meer actieve reizen dan het nieuwe aantal.
          </p>
          <div className="mt-6">
            <ul className="list-disc list-inside space-y-2 text-gray-700">
              {conflictingOrganisations.map((org) => (
                <li key={org.organisatieId}>
                  {org.bedrijfsnaam} ({org.actieveReizen} actieve reizen)
                </li>
              ))}
            </ul>
          </div>
        </div>
      </StandardModal>
    </div>
  )
}
