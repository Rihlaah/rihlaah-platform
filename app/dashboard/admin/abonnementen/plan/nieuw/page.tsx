"use client"

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import AdminHeader from '@/components/ui/AdminHeader'
import PageContainer from '@/components/ui/PageContainer'
import { subscriptionPlanService } from '@/lib/database'
import type { SubscriptionPlanFormData } from '@/lib/types'

export default function NieuwPlanPage() {
  const router = useRouter()
  const [formData, setFormData] = useState<SubscriptionPlanFormData>({
    naam: '',
    prijs: 0,
    price_per_pax: 0,
    organisatoren: 1,
    actieve_reizen: 1,
    email_support: '',
    support_24_7: false
  })
  // Use string values for inputs to allow clearing
  const [prijsInput, setPrijsInput] = useState<string>('0')
  const [pricePerPaxInput, setPricePerPaxInput] = useState<string>('0')
  const [organisatorenInput, setOrganisatorenInput] = useState<string>('1')
  const [actieveReizenInput, setActieveReizenInput] = useState<string>('1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError("")

    try {
      // Convert string inputs to numbers for submission
      const pricePerPax = pricePerPaxInput === '' ? 0 : parseFloat(pricePerPaxInput) || 0
      if (pricePerPax < 0) {
        setError('Prijs per pelgrim moet een positief getal zijn.')
        setSaving(false)
        return
      }

      const submitData: SubscriptionPlanFormData = {
        ...formData,
        prijs: prijsInput === '' ? 0 : parseFloat(prijsInput) || 0,
        price_per_pax: pricePerPax,
        organisatoren: organisatorenInput === '' ? 1 : parseInt(organisatorenInput) || 1,
        actieve_reizen: actieveReizenInput === '' ? 1 : parseInt(actieveReizenInput) || 1,
      }
      
      console.log('Creating new plan:', submitData)
      await subscriptionPlanService.create(submitData)
      
      // Redirect to plans list
      router.push('/dashboard/admin/abonnementen')
    } catch (err) {
      console.error('Error creating plan:', err)
      setError('Er is een fout opgetreden bij het aanmaken van het plan.')
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    router.push('/dashboard/admin/abonnementen')
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="plan-profiel" />
      
      <PageContainer>
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Nieuw abonnementsplan</h1>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        <div className="bg-white rounded-lg p-6 shadow-sm border border-gray-200">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Naam *</label>
                <input
                  type="text"
                  value={formData.naam}
                  onChange={(e) => setFormData({ ...formData, naam: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="Bijv. Lite, Boost, Max"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Prijs (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={prijsInput}
                  onChange={(e) => setPrijsInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="99.00"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Prijs per pelgrim (€) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={pricePerPaxInput}
                  onChange={(e) => setPricePerPaxInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="0.00"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Organisatoren *</label>
                <input
                  type="number"
                  min="-1"
                  value={organisatorenInput}
                  onChange={(e) => setOrganisatorenInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="1 (of -1 voor onbeperkt)"
                />
                <p className="text-xs text-gray-500 mt-1">Gebruik -1 voor onbeperkt</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Actieve reizen *</label>
                <input
                  type="number"
                  min="-1"
                  value={actieveReizenInput}
                  onChange={(e) => setActieveReizenInput(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="3 (of -1 voor onbeperkt)"
                />
                <p className="text-xs text-gray-500 mt-1">Gebruik -1 voor onbeperkt</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">E-mail support *</label>
                <input
                  type="text"
                  value={formData.email_support}
                  onChange={(e) => setFormData({ ...formData, email_support: e.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                  placeholder="Bijv. 2 werkdagen, 1 werkdag, Priority"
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
                type="submit"
                disabled={saving}
                className="bg-yellow-400 text-white px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors disabled:opacity-50"
              >
                {saving ? 'Aanmaken...' : 'Plan aanmaken'}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="bg-gray-300 text-gray-700 px-4 py-2 rounded-lg hover:bg-gray-400 transition-colors"
              >
                Annuleren
              </button>
            </div>
          </form>
        </div>
      </PageContainer>
    </div>
  )
}
