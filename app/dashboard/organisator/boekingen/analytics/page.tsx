'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import PageContainer from '@/components/ui/PageContainer'
import PageTitle from '@/components/ui/PageTitle'
import SectionTitle from '@/components/ui/SectionTitle'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts'
import { Eye, MousePointerClick, ShoppingCart, Percent, ArrowDown, Users, Home, FileText, CreditCard } from 'lucide-react'
import SelectField from '@/components/ui/SelectField'

interface AnalyticsEvent {
  event_type: string
  device_type: string
  session_id: string
  trip_id: string
  created_at: string
}

interface Trip {
  id: string
  reisnaam: string
  startdatum?: string | null
}

interface FunnelStep {
  label: string
  count: number
  percentage: number
  isOptional?: boolean
  isSecondary?: boolean
}

interface AnalyticsData {
  funnel: {
    views: number
    interactions: number
    checkouts: number
    sales: number
  }
  deviceDistribution: {
    mobile: number
    desktop: number
    tablet: number
  }
  conversionRate: number
  funnelSteps: FunnelStep[]
  secondaryStats: {
    extras: number
    paymentSchedule: number
    paymentMethod: number
  }
}

type DateRange = 'today' | '7days' | '30days' | 'year' | 'custom'

// Helper function to format percentage (only show decimals if needed)
const formatPercentage = (value: number): string => {
  const rounded = parseFloat(value.toFixed(2))
  // If it's a whole number, don't show decimals
  return rounded === Math.round(rounded) ? rounded.toString() : rounded.toFixed(2)
}

// FunnelStepBar Component
interface FunnelStepBarProps {
  label: string
  count: number
  percentage: number
  icon: React.ReactNode
}

function FunnelStepBar({ label, count, percentage, icon }: FunnelStepBarProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [containerWidth, setContainerWidth] = useState<number>(0)

  useEffect(() => {
    const updateWidth = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.offsetWidth)
      }
    }

    updateWidth()
    window.addEventListener('resize', updateWidth)
    return () => window.removeEventListener('resize', updateWidth)
  }, [])

  return (
    <div 
      ref={containerRef}
      className="relative w-full h-16 rounded-lg border-2 border-yellow-500 bg-white overflow-hidden"
    >
      {/* LAAG 1: Achtergrond (Wit) - Zichtbaar bij 0% vulling of het lege deel */}
      <div className="absolute inset-0 flex items-center justify-between px-6 text-yellow-600">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <div className="text-yellow-500 flex-shrink-0">
            {icon}
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-base truncate">{label}</div>
            <div className="text-base opacity-80">{count} sessies</div>
          </div>
        </div>
        <div className="text-right flex-shrink-0 ml-4">
          <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
        </div>
      </div>

      {/* LAAG 2: Vulling (Geel) - Zichtbaar bij vulling, ligt BOVENOP laag 1 */}
      <div 
        className="absolute top-0 left-0 h-full bg-yellow-500 overflow-hidden transition-all duration-500 ease-out"
        style={{ width: `${percentage}%` }}
      >
        {/* 
          TRUC: Gebruik de gemeten container breedte om de tekst exact op dezelfde plek te houden
          De inner div heeft de volledige container breedte, maar wordt geclipt door de parent overflow
        */}
        <div 
          className="absolute top-0 left-0 h-full flex items-center justify-between px-6 text-white"
          style={{ 
            width: containerWidth > 0 ? `${containerWidth}px` : '100%'
          }}
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="text-white opacity-90 flex-shrink-0">
              {icon}
            </div>
            <div className="min-w-0">
              <div className="font-semibold text-base truncate">{label}</div>
              <div className="text-base opacity-90">{count} sessies</div>
            </div>
          </div>
          <div className="text-right flex-shrink-0 ml-4">
            <div className="text-xl font-bold">{formatPercentage(percentage)}%</div>
          </div>
        </div>
      </div>
    </div>
  )
}

// FunnelStepsList Component
interface FunnelStepsListProps {
  steps: FunnelStep[]
  secondaryStats: {
    extras: number
    paymentSchedule: number
    paymentMethod: number
  }
  roomsCount: number
}

function FunnelStepsList({ steps, secondaryStats, roomsCount }: FunnelStepsListProps) {
  const getStepIcon = (label: string) => {
    if (label.includes('Pagina')) return <Eye className="w-5 h-5" />
    if (label.includes('Personen')) return <Users className="w-5 h-5" />
    if (label.includes('Kamer')) return <Home className="w-5 h-5" />
    if (label.includes('Gegevens')) return <FileText className="w-5 h-5" />
    if (label.includes('Betaalmethode')) return <CreditCard className="w-5 h-5" />
    if (label.includes('Aankoop')) return <ShoppingCart className="w-5 h-5" />
    return <MousePointerClick className="w-5 h-5" />
  }

  const getExtrasEngagementRate = () => {
    if (roomsCount === 0) return 0
    return parseFloat(((secondaryStats.extras / roomsCount) * 100).toFixed(2))
  }

  const getPaymentScheduleRate = () => {
    const step1Completed = steps.find(s => s.label === 'Klik "Naar Gegevens"')?.count || 0
    if (step1Completed === 0) return 0
    return parseFloat(((secondaryStats.paymentSchedule / step1Completed) * 100).toFixed(2))
  }

  // Find step indices for positioning side stats
  const roomsStepIndex = steps.findIndex(s => s.label === 'Kamer Selectie')
  const detailsStepIndex = steps.findIndex(s => s.label === 'Gegevens Invullen')
  const viewsCount = steps.find(s => s.label === 'Pagina Bekeken')?.count || 0

  // Calculate max width for funnel (100% = full width)
  const maxFunnelWidth = '100%'

  return (
    <div className="flex gap-8 items-start">
      {/* Main Funnel (Left Side) */}
      <div className="flex-1">
        <div className="space-y-0">
          {steps.map((step, index) => {
            const nextStep = steps[index + 1]
            
            // BEREKENING: Absolute verschil in procentpunten (bereken direct vanuit counts om afrondingsfouten te voorkomen)
            // Bijv: (8 - 3) / 8 * 100 = 62.5%
            let dropOffAbsolute = 0
            if (nextStep && step.count > 0) {
              const dropOffValue = ((step.count - nextStep.count) / step.count) * 100
              dropOffAbsolute = Math.max(0, parseFloat(dropOffValue.toFixed(2)))
            }
            const hasHighDropOff = dropOffAbsolute > 5

            return (
              <div key={step.label} className="relative flex flex-col items-center">
                {/* 1. De Balk (FunnelStepBar) */}
                <div className="w-full z-20">
                  <FunnelStepBar
                    label={step.label}
                    count={step.count}
                    percentage={step.percentage}
                    icon={getStepIcon(step.label)}
                  />
                </div>

                {/* 2. De Pijl (Tussen Huidig en Volgend) */}
                {nextStep && (
                  <div className="flex flex-col items-center justify-center py-2 z-10">
                    <ArrowDown className={`w-4 h-4 ${hasHighDropOff ? 'text-red-500' : 'text-gray-400'}`} />
                    {dropOffAbsolute > 0 && (
                      <span className={`text-xs font-bold mt-1 ${hasHighDropOff ? 'text-red-500' : 'text-gray-500'}`}>
                        -{formatPercentage(dropOffAbsolute)}%
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Side Stats (Right Side) */}
      <div className="w-72 space-y-4 sticky top-8">
        {/* Extra's Stat */}
        {secondaryStats.extras > 0 && roomsStepIndex >= 0 && (
          <div className="bg-gradient-to-br from-blue-50 to-blue-100 border-2 border-blue-300 rounded-xl p-5 shadow-md">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-3xl">🧩</span>
              <span className="text-base font-semibold text-gray-800">Extra's</span>
            </div>
            <div className="text-4xl font-bold text-blue-600 mb-2">
              {formatPercentage(getExtrasEngagementRate())}%
            </div>
            <div className="text-sm text-gray-700 leading-relaxed">
              <strong>{secondaryStats.extras}</strong> van <strong>{roomsCount}</strong> bekeek extra's
            </div>
            <div className="mt-2 text-xs text-gray-600 italic">
              (Optioneel - geen drop-off)
            </div>
          </div>
        )}

        {/* Payment Schedule Stat */}
        {secondaryStats.paymentSchedule > 0 && detailsStepIndex >= 0 && (
          <div className="bg-gradient-to-br from-green-50 to-green-100 border-2 border-green-300 rounded-xl p-5 shadow-md">
            <div className="flex items-center gap-3 mb-3">
              <span className="text-3xl">💰</span>
              <span className="text-base font-semibold text-gray-800">Betaalregeling</span>
            </div>
            <div className="text-4xl font-bold text-green-600 mb-2">
              {formatPercentage(getPaymentScheduleRate())}%
            </div>
            <div className="text-sm text-gray-700 leading-relaxed">
              <strong>{secondaryStats.paymentSchedule}</strong> koos voor aanbetaling
            </div>
          </div>
        )}
      </div>
    </div>
  )
}


export default function BookingAnalyticsPage() {
  const router = useRouter()
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null)
  const [allEvents, setAllEvents] = useState<AnalyticsEvent[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [selectedTripId, setSelectedTripId] = useState<string>('all')
  const [dateRange, setDateRange] = useState<DateRange>('year')
  const [customStartDate, setCustomStartDate] = useState<string>('')
  const [customEndDate, setCustomEndDate] = useState<string>('')

  useEffect(() => {
    const getUser = async () => {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser()
        if (!authUser) {
          router.push('/login')
          return
        }

        const { data: userData } = await supabase
          .from('users')
          .select('*, organisaties(*)')
          .eq('auth_user_id', authUser.id)
          .single()

        if (!userData) {
          router.push('/login')
          return
        }

        setUser(userData)
      } catch (error) {
        console.error('Error loading user:', error)
        router.push('/login')
      } finally {
        setLoading(false)
      }
    }

    getUser()
  }, [router])

  const loadTrips = async () => {
    if (!user?.organisatie_id) return

    try {
      const { data: tripsData, error: tripsError } = await supabase
        .from('trips')
        .select('id, reisnaam, startdatum')
        .eq('organisatie_id', user.organisatie_id)
        .order('startdatum', { ascending: false })

      if (tripsError) {
        console.error('Error loading trips:', tripsError)
        return
      }

      if (tripsData) {
        // Additional client-side sort to ensure descending order (newest/future trips first)
        const sortedTrips = [...tripsData].sort((a, b) => {
          const dateA = a.startdatum ? new Date(a.startdatum).getTime() : 0
          const dateB = b.startdatum ? new Date(b.startdatum).getTime() : 0
          return dateB - dateA // Descending: newest/future trips first
        })
        setTrips(sortedTrips)
      }
    } catch (error) {
      console.error('Error loading trips:', error)
    }
  }

  useEffect(() => {
    if (user?.organisatie_id) {
      loadTrips()
    }
  }, [user])

  useEffect(() => {
    if (user?.organisatie_id) {
      loadAnalytics()
    }
  }, [user, dateRange, customStartDate, customEndDate])

  useEffect(() => {
    // Recalculate analytics when trip filter changes
    if (allEvents.length > 0 || allEvents.length === 0) {
      calculateAnalytics(allEvents)
    }
  }, [selectedTripId])

  const getDateRange = (): { start: string; end: string } => {
    const now = new Date()
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)

    switch (dateRange) {
      case 'today':
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
        return {
          start: todayStart.toISOString(),
          end: end.toISOString()
        }
      case '7days':
        const weekStart = new Date(now)
        weekStart.setDate(weekStart.getDate() - 7)
        weekStart.setHours(0, 0, 0, 0)
        return {
          start: weekStart.toISOString(),
          end: end.toISOString()
        }
      case '30days':
        const monthStart = new Date(now)
        monthStart.setDate(monthStart.getDate() - 30)
        monthStart.setHours(0, 0, 0, 0)
        return {
          start: monthStart.toISOString(),
          end: end.toISOString()
        }
      case 'year':
        const yearStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0)
        return {
          start: yearStart.toISOString(),
          end: end.toISOString()
        }
      case 'custom':
        if (!customStartDate || !customEndDate) {
          const fallbackStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0)
          return {
            start: fallbackStart.toISOString(),
            end: end.toISOString()
          }
        }
        const customStart = new Date(customStartDate)
        customStart.setHours(0, 0, 0, 0)
        const customEnd = new Date(customEndDate)
        customEnd.setHours(23, 59, 59, 999)
        return {
          start: customStart.toISOString(),
          end: customEnd.toISOString()
        }
      default:
        const defaultStart = new Date(now.getFullYear(), 0, 1, 0, 0, 0)
        return {
          start: defaultStart.toISOString(),
          end: end.toISOString()
        }
    }
  }

  const loadAnalytics = async () => {
    if (!user?.organisatie_id) return

    try {
      setLoading(true)
      setError(null)

      // First, get trip IDs for this organisation
      const { data: orgTrips } = await supabase
        .from('trips')
        .select('id')
        .eq('organisatie_id', user.organisatie_id)

      if (!orgTrips || orgTrips.length === 0) {
        setAllEvents([])
        calculateAnalytics([])
        return
      }

      const tripIds = orgTrips.map(t => t.id)

      // Get all events for these trips
      const { data: events, error: eventsError } = await supabase
        .from('booking_analytics_events')
        .select('event_type, device_type, session_id, trip_id, created_at')
        .in('trip_id', tripIds)
        .order('created_at', { ascending: false })

      if (eventsError) {
        console.error('Error loading analytics:', eventsError)
        setError('Fout bij het laden van analytics data')
        return
      }

      setAllEvents(events || [])
    } catch (error: any) {
      console.error('Error loading analytics:', error)
      setError(error.message || 'Er is een fout opgetreden bij het laden van de analytics')
    } finally {
      setLoading(false)
    }
  }

  const calculateAnalytics = (events: AnalyticsEvent[]) => {
    const { start, end } = getDateRange()

    // Filter events by date range and trip
    const filteredEvents = events.filter(event => {
      const eventDate = new Date(event.created_at)
      const isWithinDateRange = eventDate >= new Date(start) && eventDate <= new Date(end)
      const matchesTrip = selectedTripId === 'all' || event.trip_id === selectedTripId
      return isWithinDateRange && matchesTrip
    })

    // Get unique sessions per event type (for main flow)
    const uniqueSessionsByEvent: Record<string, Set<string>> = {
      view_page: new Set(),
      interaction_start: new Set(),
      interaction_persons: new Set(),
      interaction_rooms: new Set(),
      interaction_extras: new Set(),
      step_1_completed: new Set(),
      interaction_details_form: new Set(),
      interaction_payment_schedule: new Set(),
      interaction_payment_method: new Set(),
      step2_details: new Set(),
      purchase_completed: new Set(),
    }

    filteredEvents.forEach((event) => {
      if (event.event_type && event.session_id) {
        uniqueSessionsByEvent[event.event_type]?.add(event.session_id)
      }
    })

    // Calculate main funnel metrics (backwards compatible)
    const funnel = {
      views: uniqueSessionsByEvent.view_page.size,
      interactions: uniqueSessionsByEvent.interaction_start.size,
      checkouts: uniqueSessionsByEvent.step2_details.size,
      sales: uniqueSessionsByEvent.purchase_completed.size,
    }

    // Calculate granular funnel steps
    const views = uniqueSessionsByEvent.view_page.size
    const persons = uniqueSessionsByEvent.interaction_persons.size
    const rooms = uniqueSessionsByEvent.interaction_rooms.size
    const step1Completed = uniqueSessionsByEvent.step_1_completed.size
    const detailsForm = uniqueSessionsByEvent.interaction_details_form.size
    const purchase = uniqueSessionsByEvent.purchase_completed.size

    // Build funnel steps - ALL percentages relative to views (Stap 1)
    // This creates the funnel shape (wide at top, narrow at bottom)
    const paymentMethod = uniqueSessionsByEvent.interaction_payment_method.size
    
    const funnelSteps: FunnelStep[] = [
      {
        label: 'Pagina bekeken',
        count: views,
        percentage: 100, // Always 100% as baseline
      },
      {
        label: 'Personen geselecteerd',
        count: persons,
        percentage: views > 0 ? parseFloat(((persons / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Kamer geselecteerd',
        count: rooms,
        percentage: views > 0 ? parseFloat(((rooms / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Verder gegaan naar gegevens',
        count: step1Completed,
        percentage: views > 0 ? parseFloat(((step1Completed / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Gegevens ingevuld',
        count: detailsForm,
        percentage: views > 0 ? parseFloat(((detailsForm / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Betaalmethode geselecteerd',
        count: paymentMethod,
        percentage: views > 0 ? parseFloat(((paymentMethod / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Boeking voltooid',
        count: purchase,
        percentage: views > 0 ? parseFloat(((purchase / views) * 100).toFixed(2)) : 0,
      },
    ]

    // Secondary stats (optional engagement)
    const secondaryStats = {
      extras: uniqueSessionsByEvent.interaction_extras.size,
      paymentSchedule: uniqueSessionsByEvent.interaction_payment_schedule.size,
      paymentMethod: uniqueSessionsByEvent.interaction_payment_method.size,
    }

    // Calculate device distribution (based on view_page events)
    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 }
    const deviceSessions = new Set<string>()

    filteredEvents
      .filter(e => e.event_type === 'view_page')
      .forEach((event) => {
        if (event.session_id && !deviceSessions.has(event.session_id)) {
          deviceSessions.add(event.session_id)
          if (event.device_type === 'mobile') deviceCounts.mobile++
          else if (event.device_type === 'desktop') deviceCounts.desktop++
          else if (event.device_type === 'tablet') deviceCounts.tablet++
        }
      })

    // Calculate conversion rate
    const conversionRate = funnel.views > 0 
      ? (funnel.sales / funnel.views) * 100 
      : 0

    setAnalyticsData({
      funnel,
      deviceDistribution: deviceCounts,
      conversionRate,
      funnelSteps,
      secondaryStats,
    })
  }

  useEffect(() => {
    if (allEvents.length > 0 || allEvents.length === 0) {
      calculateAnalytics(allEvents)
    }
  }, [allEvents, dateRange, customStartDate, customEndDate, selectedTripId])

  const getFunnelChartData = () => {
    if (!analyticsData) return []
    return [
      { name: 'Bekeken', value: analyticsData.funnel.views },
      { name: 'Interactie', value: analyticsData.funnel.interactions },
      { name: 'Gegevens', value: analyticsData.funnel.checkouts },
      { name: 'Betaald', value: analyticsData.funnel.sales },
    ]
  }

  const getDeviceChartData = () => {
    if (!analyticsData) return []
    const total = analyticsData.deviceDistribution.mobile + 
                  analyticsData.deviceDistribution.desktop + 
                  analyticsData.deviceDistribution.tablet
    
    if (total === 0) return []

    return [
      { name: 'Desktop', value: analyticsData.deviceDistribution.desktop },
      { name: 'Mobiel', value: analyticsData.deviceDistribution.mobile },
      { name: 'Tablet', value: analyticsData.deviceDistribution.tablet },
    ]
  }

  const getTotalDevices = () => {
    if (!analyticsData) return 0
    return analyticsData.deviceDistribution.mobile + 
           analyticsData.deviceDistribution.desktop + 
           analyticsData.deviceDistribution.tablet
  }

  const formatDeviceLabel = (value: any) => {
    const numValue = typeof value === 'number' ? value : Number(value) || 0
    const total = getTotalDevices()
    if (total === 0) return `${numValue}`
    const percentage = parseFloat(((numValue / total) * 100).toFixed(2))
    return `${numValue} (${formatPercentage(percentage)}%)`
  }

  const formatDeviceTooltip = (value: number) => {
    const total = getTotalDevices()
    if (total === 0) return [`${value}`, 'Aantal']
    const percentage = parseFloat(((value / total) * 100).toFixed(2))
    return [`${value} (${formatPercentage(percentage)}%)`, 'Aantal']
  }

  if (loading && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center">Laden...</div>
        </PageContainer>
      </div>
    )
  }

  if (error && !analyticsData) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganisatorHeader currentPage="boekingen-analytics" />
        <PageContainer>
          <div className="text-center text-red-600">{error}</div>
        </PageContainer>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganisatorHeader currentPage="boekingen-analytics" />
      
      <PageContainer>
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <PageTitle title="Boeking Analytics" />
          
          {/* Filters */}
          <div className="flex items-center gap-4">
            {/* Trip Selector */}
            <SelectField
              value={selectedTripId}
              onChange={(value) => setSelectedTripId(value)}
              options={[
                { value: 'all', label: 'Alle reizen' },
                ...trips.map(trip => ({
                  value: trip.id,
                  label: trip.reisnaam
                }))
              ]}
              placeholder="Selecteer reis"
            />
            
            {/* Date Range Selector */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRange)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
            >
              <option value="today">Vandaag</option>
              <option value="7days">7 dagen</option>
              <option value="30days">30 dagen</option>
              <option value="year">Dit jaar</option>
              <option value="custom">Aangepast</option>
            </select>
            
            {dateRange === 'custom' && (
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
                <span className="text-gray-600">t/m</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-yellow-400 focus:border-transparent"
                />
              </div>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {analyticsData && (
          <>
            {/* KPI Cards - Grid 4 kolommen */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {/* Totaal Bekeken */}
              <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                <div className="flex items-center justify-center mb-2">
                  <Eye className="w-6 h-6 text-yellow-400 mr-2" />
                  <div className="text-base text-gray-600">Totaal bekeken</div>
                </div>
                <div className="text-4xl font-bold mb-1 text-yellow-400">
                  {analyticsData.funnel.views}
                </div>
              </div>

              {/* Interactie Gestart */}
              <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                <div className="flex items-center justify-center mb-2">
                  <MousePointerClick className="w-6 h-6 text-yellow-400 mr-2" />
                  <div className="text-base text-gray-600">Interactie gestart</div>
                </div>
                <div className="text-4xl font-bold mb-1 text-yellow-400">
                  {analyticsData.funnel.interactions}
                </div>
              </div>

              {/* Boeking Afgerond */}
              <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                <div className="flex items-center justify-center mb-2">
                  <ShoppingCart className="w-6 h-6 text-yellow-400 mr-2" />
                  <div className="text-base text-gray-600">Boeking afgerond</div>
                </div>
                <div className="text-4xl font-bold mb-1 text-yellow-400">
                  {analyticsData.funnel.sales}
                </div>
              </div>

              {/* Conversie Percentage */}
              <div className="bg-white rounded-xl shadow-sm p-6 text-center">
                <div className="flex items-center justify-center mb-2">
                  <Percent className="w-6 h-6 text-yellow-400 mr-2" />
                  <div className="text-base text-gray-600">Conversie</div>
                </div>
                <div className="text-4xl font-bold mb-1 text-yellow-400">
                  {formatPercentage(analyticsData.conversionRate)}%
                </div>
              </div>
            </div>

            {/* Funnel Steps List */}
            <div className="bg-white rounded-xl shadow-sm p-6 mb-8">
              <SectionTitle title="Boekingsfunnel" className="mb-6" />
              <FunnelStepsList 
                steps={analyticsData.funnelSteps}
                secondaryStats={analyticsData.secondaryStats}
                roomsCount={analyticsData.funnelSteps.find(s => s.label === 'Kamer Selectie')?.count || 0}
              />
            </div>

            {/* Chart Section */}
            <div className="mb-8">
              {/* Secondary Chart - Devices */}
              <div className="bg-white rounded-xl shadow-sm p-6 w-1/2">
                <SectionTitle title="Apparaten" className="mb-6" />
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={getDeviceChartData()}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis 
                      allowDecimals={false}
                      domain={[0, (dataMax: number) => Math.ceil(dataMax) + 1]}
                    />
                    <Tooltip formatter={formatDeviceTooltip} />
                    <Bar dataKey="value" fill="#eab308">
                      <LabelList 
                        dataKey="value" 
                        formatter={formatDeviceLabel}
                        position="top"
                        offset={15}
                        content={({ value, x, y, width }: any) => {
                          if (!value) return null
                          return (
                            <text
                              x={x + width / 2}
                              y={y - 5}
                              fill="#000"
                              fontSize="14"
                              textAnchor="middle"
                              style={{ zIndex: 10, pointerEvents: 'none' }}
                            >
                              {formatDeviceLabel(value)}
                            </text>
                          )
                        }}
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </PageContainer>
    </div>
  )
}
