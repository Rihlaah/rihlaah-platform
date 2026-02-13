'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import { userService } from '@/lib/database'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import PageContainer from '@/components/ui/PageContainer'
import PageTitle from '@/components/ui/PageTitle'
import { Star, StarHalf, ChevronRight } from 'lucide-react'

// Category keys used in the app (match survey_questions.category)
const CATEGORY_KEYS = [
  'organisatie',
  'communicatie',
  'begeleiding',
  'reisschema',
  'accommodatie',
  'transport',
  'religieuze_begeleiding',
  'aanbeveling',
] as const

const CATEGORY_LABELS: Record<string, string> = {
  organisatie: 'Organisatie',
  communicatie: 'Communicatie',
  begeleiding: 'Begeleiding',
  reisschema: 'Reisschema',
  accommodatie: 'Accomodatie',
  transport: 'Transport',
  religieuze_begeleiding: 'Religieuze begeleiding',
  aanbeveling: 'Aanbeveling',
}

// Raw row from Supabase (flat: one row per answer)
interface SurveyAnswerRow {
  submission_id: string
  rating_value: number
  question?: { category: string } | null
  submission?: {
    id: string
    user_id: string
    trip?: { reisnaam?: string } | null
  } | null
}

// Grouped submission with category averages
export interface FeedbackRow {
  submission_id: string
  pilgrim_name: string
  trip_name: string
  organisatie: number
  communicatie: number
  begeleiding: number
  reisschema: number
  accommodatie: number
  transport: number
  religieuze_begeleiding: number
  aanbeveling: number // NPS 0-10, display with 2 decimals
}

/** Group flat answer rows by submission_id and compute per-category averages (Communicatie = avg of its 2 questions). */
function groupAnswersBySubmission(rows: SurveyAnswerRow[], pilgrimsMap: Record<string, string>): FeedbackRow[] {
  const bySubmission = new Map<string, SurveyAnswerRow[]>()
  for (const row of rows) {
    if (!row.submission_id) continue
    const list = bySubmission.get(row.submission_id) || []
    list.push(row)
    bySubmission.set(row.submission_id, list)
  }

  const result: FeedbackRow[] = []
  for (const [submissionId, answers] of bySubmission) {
    const submission = answers[0]?.submission
    const trip = submission?.trip
    const pilgrim_name = pilgrimsMap[submission?.user_id || ''] || 'Onbekend'
    const trip_name = trip?.reisnaam ?? 'Onbekende reis'

    const byCategory = new Map<string, number[]>()
    for (const a of answers) {
      const cat = (a.question?.category ?? '').toLowerCase().replace(/\s+/g, '_')
      if (!cat) continue
      const list = byCategory.get(cat) || []
      list.push(Number(a.rating_value))
      byCategory.set(cat, list)
    }

    const avg = (key: string): number => {
      const list = byCategory.get(key) || []
      if (list.length === 0) return 0
      return list.reduce((s, n) => s + n, 0) / list.length
    }

    result.push({
      submission_id: submissionId,
      pilgrim_name,
      trip_name,
      organisatie: avg('organisatie'),
      communicatie: avg('communicatie'),
      begeleiding: avg('begeleiding'),
      reisschema: avg('reisschema'),
      accommodatie: avg('accommodatie'),
      transport: avg('transport'),
      religieuze_begeleiding: avg('religieuze_begeleiding'),
      aanbeveling: avg('aanbeveling'),
    })
  }
  return result
}

/** Compute overall category averages (1-5 stars) across all rows. Big star = organisatie only. */
function summaryAverages(rows: FeedbackRow[]): { categoryAverages: Record<string, number>; organisatieAverage: number } {
  const sums: Record<string, number> = {}
  const counts: Record<string, number> = {}
  for (const key of CATEGORY_KEYS) {
    sums[key] = 0
    counts[key] = 0
  }
  let organisatieSum = 0
  let organisatieCount = 0

  for (const row of rows) {
    for (const key of CATEGORY_KEYS) {
      const v = row[key as keyof FeedbackRow]
      if (typeof v === 'number' && !Number.isNaN(v)) {
        sums[key] += v
        counts[key] += 1
      }
    }
    if (typeof row.organisatie === 'number' && !Number.isNaN(row.organisatie)) {
      organisatieSum += row.organisatie
      organisatieCount += 1
    }
  }

  const categoryAverages: Record<string, number> = {}
  for (const key of CATEGORY_KEYS) {
    categoryAverages[key] = counts[key] ? sums[key] / counts[key] : 0
  }
  const organisatieAverage = organisatieCount ? organisatieSum / organisatieCount : 0
  return { categoryAverages, organisatieAverage }
}

function renderStars(avg: number, maxStars = 5) {
  // Rond af op de dichtstbijzijnde halve ster (bijv. 4.2 -> 4.0, 4.4 -> 4.5, 4.8 -> 5.0)
  const roundedAvg = Math.round(avg * 2) / 2
  const full = Math.floor(roundedAvg)
  const hasHalf = roundedAvg % 1 !== 0

  const stars = []
  for (let i = 0; i < maxStars; i++) {
    if (i < full) {
      stars.push(<Star key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />)
    } else if (i === full && hasHalf) {
      // Echte halve ster
      stars.push(<StarHalf key={i} className="w-5 h-5 fill-amber-400 text-amber-400" />)
    } else {
      // Lege ster (lichter grijs gemaakt voor beter contrast)
      stars.push(<Star key={i} className="w-5 h-5 text-gray-300" />)
    }
  }
  return stars
}

export default function FeedbackPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [rows, setRows] = useState<FeedbackRow[]>([])
  const [filterReis, setFilterReis] = useState<string>('')
  const [filterPeriode, setFilterPeriode] = useState<string>('')

  useEffect(() => {
    const init = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }
        const userData = await userService.getById(authUser.id)
        if (!userData) {
          router.push('/login')
          return
        }
        setUser(userData)
      } catch (e) {
        console.error(e)
        router.push('/login')
      }
    }
    init()
  }, [router])

  useEffect(() => {
    if (!user?.organisatie_id) return
    const fetchFeedback = async () => {
      setLoading(true)
      try {
        // 1. Fetch survey data (without profile join)
        const { data: rawData, error } = await supabase
          .from('survey_answers')
          .select(`
            submission_id,
            rating_value,
            question:survey_questions!inner(category),
            submission:survey_submissions!inner(
              id,
              user_id,
              trip:trips(reisnaam)
            )
          `)

        if (error) {
          console.warn('Feedback fetch error:', error.message)
          setRows([])
          return
        }

        const typed = (rawData || []) as unknown as SurveyAnswerRow[]

        // 2. Extract unique user_ids from submissions
        const userIds = [...new Set(typed.map(r => r.submission?.user_id).filter(Boolean))] as string[]

        // 3. Fetch pilgrim names
        const pilgrimsMap: Record<string, string> = {}
        if (userIds.length > 0) {
          const { data: pilgrimsData } = await supabase
            .from('pilgrims')
            .select('auth_user_id, voornaam, achternaam')
            .in('auth_user_id', userIds)

          if (pilgrimsData) {
            pilgrimsData.forEach(p => {
              const fullName = [p.voornaam, p.achternaam].filter(Boolean).join(' ')
              if (p.auth_user_id) {
                pilgrimsMap[p.auth_user_id] = fullName
              }
            })
          }
        }

        // 4. Group data and pass the map
        const grouped = groupAnswersBySubmission(typed, pilgrimsMap)
        setRows(grouped)
      } catch (e) {
        console.error(e)
        setRows([])
      } finally {
        setLoading(false)
      }
    }
    fetchFeedback()
  }, [user?.organisatie_id])

  const visibleRows = rows // TODO: apply filterReis and filterPeriode when backend supports
  const { categoryAverages, organisatieAverage } = summaryAverages(visibleRows)

  const handleExport = () => {
    // Placeholder: export CSV or trigger download
    console.log('Export clicked')
  }

  if (loading && !rows.length) {
    return (
      <div className="min-h-screen bg-gray-100">
        <OrganisatorHeader currentPage="feedback" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-1/4 mb-6" />
            <div className="h-24 bg-gray-200 rounded-lg mb-6" />
            <div className="h-96 bg-gray-200 rounded-lg" />
          </div>
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <OrganisatorHeader currentPage="feedback" />
      <PageContainer>
        {/* Header: Title + Filters + Export */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <PageTitle title="Feedback" />
          <div className="flex flex-wrap items-center gap-4">
            <select
              className="border border-gray-300 rounded-lg px-3 py-2 bg-white text-gray-900 focus:ring-2 focus:ring-amber-400 focus:border-transparent"
              value={filterReis}
              onChange={(e) => setFilterReis(e.target.value)}
            >
              <option value="">Filter op reis</option>
            </select>
            <select
              className="border border-gray-300 rounded-lg px-3 py-2 bg-white text-gray-900 focus:ring-2 focus:ring-amber-400 focus:border-transparent"
              value={filterPeriode}
              onChange={(e) => setFilterPeriode(e.target.value)}
            >
              <option value="">Filter op periode</option>
            </select>
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2 rounded-lg bg-[#F4B201] hover:bg-[#e0a000] text-white font-medium focus:ring-2 focus:ring-[#F4B201] focus:ring-offset-2"
            >
              Exporteer
            </button>
          </div>
        </div>

        {/* Summary card - white, light theme */}
        <div className="bg-white rounded-xl p-6 mb-6 shadow-sm border border-gray-200">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">Samenvatting</h2>
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex flex-wrap gap-8">
              {CATEGORY_KEYS.map((key) => (
                <div key={key} className="flex flex-col items-center gap-1">
                  <span className="text-sm text-gray-600">{CATEGORY_LABELS[key] || key}</span>
                  <div className="flex gap-0.5">
                    {key === 'aanbeveling'
                      ? <span className="text-amber-600 font-medium">{categoryAverages[key]?.toFixed(1) ?? '-'}</span>
                      : renderStars(categoryAverages[key] ?? 0)}
                  </div>
                </div>
              ))}
            </div>
            {/* Total score highlight - accent card */}
            <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-5 py-4 flex items-center gap-3">
              <Star className="w-12 h-12 fill-amber-400 text-amber-400" />
              <span className="text-4xl font-bold text-yellow-600">
                {organisatieAverage > 0 ? organisatieAverage.toFixed(2).replace('.', ',') : '-'}
              </span>
            </div>
          </div>
        </div>

        {/* Table card - white, light theme */}
        <div className="bg-white rounded-xl overflow-hidden shadow-sm border border-gray-200 mt-6">
          <div className="bg-[#F4B201] px-6 py-3">
            <h2 className="text-lg font-semibold text-white">Feedback</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-center">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200">
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Pelgrim</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Reis</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Organisatie</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Communicatie</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Begeleiding</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Reisschema</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Accomodatie</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Transport</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Religieuze beg.</th>
                  <th className="px-4 py-3 text-gray-800 font-bold text-center">Aanbeveling</th>
                  <th className="px-4 py-3 w-10 text-center" />
                </tr>
              </thead>
              <tbody>
                {visibleRows.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-8 text-center text-gray-500 bg-white">
                      Nog geen feedback beschikbaar.
                    </td>
                  </tr>
                ) : (
                  visibleRows.map((row) => (
                    <tr key={row.submission_id} className="bg-white border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-4 py-3 text-center text-gray-700">{row.pilgrim_name}</td>
                      <td className="px-4 py-3 text-center text-gray-700">{row.trip_name}</td>
                      {(['organisatie', 'communicatie', 'begeleiding', 'reisschema', 'accommodatie', 'transport', 'religieuze_begeleiding'] as const).map((key) => {
                        const v = row[key]
                        const isLow = typeof v === 'number' && v < 4 && key !== 'aanbeveling'
                        return (
                          <td
                            key={key}
                            className={`px-4 py-3 text-center text-gray-700 ${isLow ? 'bg-red-50 text-red-700' : ''}`}
                          >
                            {typeof v === 'number' && !Number.isNaN(v) ? v.toFixed(1).replace('.', ',') : '-'}
                          </td>
                        )
                      })}
                      <td className="px-4 py-3 text-center text-gray-700">
                        {typeof row.aanbeveling === 'number' && !Number.isNaN(row.aanbeveling)
                          ? row.aanbeveling.toFixed(2).replace('.', ',')
                          : '-'}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <ChevronRight className="w-5 h-5 text-gray-400 inline-block" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </PageContainer>
    </div>
  )
}
