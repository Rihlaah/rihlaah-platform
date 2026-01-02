'use client'

import { useState, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { checkUserRole } from '@/lib/authUtils'
import { userService } from '@/lib/database'
import AdminHeader from '@/components/ui/AdminHeader'
import { updateInvoiceStatus } from '@/lib/actions/finance'
import Image from 'next/image'

interface FinanceData {
  organization_id: string
  bedrijfsnaam: string
  logo_url: string | null
  aantal_boekingen: number
  aantal_pelgrims: number
  vaste_kosten: number
  variabele_kosten: number
  totaal_bedrag: number
  invoice_status: 'open' | 'paid'
}

const MONTHS = [
  { value: 1, label: 'Januari' },
  { value: 2, label: 'Februari' },
  { value: 3, label: 'Maart' },
  { value: 4, label: 'April' },
  { value: 5, label: 'Mei' },
  { value: 6, label: 'Juni' },
  { value: 7, label: 'Juli' },
  { value: 8, label: 'Augustus' },
  { value: 9, label: 'September' },
  { value: 10, label: 'Oktober' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
]

export default function FinancePage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [financeData, setFinanceData] = useState<FinanceData[]>([])
  const [dataLoading, setDataLoading] = useState(false)
  const [updatingStatus, setUpdatingStatus] = useState<string | null>(null)

  // Get month and year from URL params, default to current month
  const currentDate = new Date()
  const defaultMonth = currentDate.getMonth() + 1
  const defaultYear = currentDate.getFullYear()

  const [selectedMonth, setSelectedMonth] = useState<number>(
    parseInt(searchParams.get('month') || String(defaultMonth), 10)
  )
  const [selectedYear, setSelectedYear] = useState<number>(
    parseInt(searchParams.get('year') || String(defaultYear), 10)
  )

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        // Check if user has admin role
        const adminUser = await checkUserRole('admin')
        
        if (!adminUser) {
          const dbUser = await userService.getById(authUser.id)
          if (dbUser) {
            const { getPrimaryRole } = await import('@/lib/roleUtils')
            const primaryRole = getPrimaryRole(dbUser.role)
            
            switch (primaryRole) {
              case 'organisator':
                router.push("/dashboard/organisator")
                break
              case 'guide':
                router.push("/dashboard/guide")
                break
              case 'pilgrim':
                router.push("/dashboard/pilgrim")
                break
              default:
                router.push("/login")
            }
          } else {
            router.push("/login")
          }
          return
        }

        setUser(authUser)
      } catch (error) {
        console.error('Error getting user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }
    getUser()
  }, [router])

  useEffect(() => {
    if (user) {
      loadFinanceData()
    }
  }, [user, selectedMonth, selectedYear])

  // Update URL when month/year changes
  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    params.set('month', String(selectedMonth))
    params.set('year', String(selectedYear))
    router.replace(`/dashboard/admin/finance?${params.toString()}`, { scroll: false })
  }, [selectedMonth, selectedYear])

  const loadFinanceData = async () => {
    try {
      setDataLoading(true)
      setError(null)

      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.access_token) {
        throw new Error('No session found')
      }

      const response = await fetch(
        `/api/admin/finance?month=${selectedMonth}&year=${selectedYear}`,
        {
          headers: {
            'Authorization': `Bearer ${session.access_token}`,
            'Content-Type': 'application/json',
          },
        }
      )

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Unknown error' }))
        throw new Error(errorData.error || `HTTP ${response.status}: ${response.statusText}`)
      }

      const result = await response.json()
      setFinanceData(result.data || [])
    } catch (error: any) {
      console.error('Error loading finance data:', error)
      setError(error.message || 'Er is een fout opgetreden bij het laden van de financiële data')
    } finally {
      setDataLoading(false)
    }
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('nl-NL', {
      style: 'currency',
      currency: 'EUR',
    }).format(amount)
  }

  const handleStatusChange = async (
    organizationId: string,
    newStatus: 'open' | 'paid'
  ) => {
    const updateKey = `${organizationId}-${selectedMonth}-${selectedYear}`
    setUpdatingStatus(updateKey)

    try {
      const result = await updateInvoiceStatus(
        organizationId,
        selectedMonth,
        selectedYear,
        newStatus
      )

      if (result.success) {
        // Update local state
        setFinanceData((prev) =>
          prev.map((item) =>
            item.organization_id === organizationId
              ? { ...item, invoice_status: newStatus }
              : item
          )
        )
      } else {
        alert(result.message || 'Fout bij het bijwerken van de status')
      }
    } catch (error: any) {
      console.error('Error updating status:', error)
      alert('Er is een fout opgetreden bij het bijwerken van de status')
    } finally {
      setUpdatingStatus(null)
    }
  }

  // Generate year options (current year and previous 2 years)
  const currentYear = new Date().getFullYear()
  const yearOptions = Array.from({ length: 3 }, (_, i) => currentYear - i)

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <AdminHeader currentPage="finance" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="text-center text-gray-600">Laden...</div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="finance" />
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Header Section */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-900">Maandoverzicht</h2>
          
          {/* Month/Year Selector */}
          <div className="flex items-center gap-3">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 text-gray-900 text-sm font-medium cursor-pointer shadow-sm"
            >
              {MONTHS.map((month) => (
                <option key={month.value} value={month.value}>
                  {month.label}
                </option>
              ))}
            </select>
            
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
              className="px-4 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-yellow-400 text-gray-900 text-sm font-medium cursor-pointer shadow-sm"
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800 text-sm">{error}</p>
          </div>
        )}

        {/* Finance Table Card */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200">
          {dataLoading ? (
            <div className="p-12 text-center text-gray-500">Laden...</div>
          ) : financeData.length === 0 ? (
            <div className="p-12 text-center text-gray-500">Geen data beschikbaar voor deze periode.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200">
                    <th className="text-left py-4 px-6 font-medium text-gray-800">
                      <div className="flex items-center gap-2">
                        Bedrijfsnaam
                        <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </th>
                    <th className="text-left py-4 px-3 font-medium text-gray-800 w-32">
                      Aantal boekingen
                    </th>
                    <th className="text-left py-4 px-3 font-medium text-gray-800 w-32">
                      Aantal pelgrims
                    </th>
                    <th className="text-left py-4 px-6 font-medium text-gray-800">
                      Vaste kosten
                    </th>
                    <th className="text-left py-4 px-6 font-medium text-gray-800">
                      Variabele kosten
                    </th>
                    <th className="text-left py-4 px-6 font-medium text-gray-800">
                      Totaalbedrag
                    </th>
                    <th className="text-left py-4 px-6 font-medium text-gray-800">
                      Status factuur
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {financeData.map((item) => {
                    const updateKey = `${item.organization_id}-${selectedMonth}-${selectedYear}`
                    const isUpdating = updatingStatus === updateKey

                    return (
                      <tr key={item.organization_id} className="hover:bg-gray-50 transition-colors">
                        <td className="py-4 px-6">
                          <span className="font-medium text-gray-900">
                            {item.bedrijfsnaam}
                          </span>
                        </td>
                        <td className="py-4 px-3">
                          <span className="text-gray-900">
                            {item.aantal_boekingen}
                          </span>
                        </td>
                        <td className="py-4 px-3">
                          <span className="text-gray-900">
                            {item.aantal_pelgrims}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <span className="text-gray-900 tabular-nums">
                            {formatCurrency(item.vaste_kosten)}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <span className="text-gray-900 tabular-nums">
                            {formatCurrency(item.variabele_kosten)}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <span className="font-medium text-gray-900 tabular-nums">
                            {formatCurrency(item.totaal_bedrag)}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-2">
                            <select
                              value={item.invoice_status}
                              onChange={(e) =>
                                handleStatusChange(
                                  item.organization_id,
                                  e.target.value as 'open' | 'paid'
                                )
                              }
                              disabled={isUpdating}
                              className={`px-3 py-2 rounded-lg border-2 font-medium cursor-pointer focus:ring-2 focus:ring-offset-1 focus:outline-none transition-colors ${
                                item.invoice_status === 'paid'
                                  ? 'bg-white border-green-500 text-green-700 hover:bg-green-50 focus:ring-green-400'
                                  : 'bg-white border-red-500 text-red-700 hover:bg-red-50 focus:ring-red-400'
                              } ${isUpdating ? 'opacity-50 cursor-not-allowed' : ''}`}
                            >
                              <option value="open">Onbetaald</option>
                              <option value="paid">Betaald</option>
                            </select>
                            {isUpdating && (
                              <div className="inline-block animate-spin rounded-full h-4 w-4 border-b-2 border-yellow-400"></div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

