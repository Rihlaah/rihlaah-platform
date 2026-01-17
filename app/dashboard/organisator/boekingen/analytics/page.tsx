'use client'

import { useState, useEffect, useRef, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabaseClient'
import OrganisatorHeader from '@/components/ui/OrganisatorHeader'
import PageContainer from '@/components/ui/PageContainer'
import PageTitle from '@/components/ui/PageTitle'
import SectionTitle from '@/components/ui/SectionTitle'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LabelList } from 'recharts'
import { Eye, MousePointerClick, ShoppingCart, Percent, ArrowDown, Users, Home, FileText, CreditCard } from 'lucide-react'
import MultiSelect from '@/components/ui/MultiSelect'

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
    <div className="flex gap-8 items-start w-full">
      {/* Main Funnel (Left Side) */}
      <div className="flex-1 min-w-0 max-w-full">
        <div className="space-y-0 w-full max-w-full">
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
              <div key={step.label} className="relative flex flex-col items-stretch w-full">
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
      <div className="w-64 flex-shrink-0 space-y-4 sticky top-8">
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
  const [allBookings, setAllBookings] = useState<any[]>([])
  const [trips, setTrips] = useState<Trip[]>([])
  const [selectedTripIds, setSelectedTripIds] = useState<string[]>([])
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
        setAllBookings([])
        calculateAnalyticsFromRPC(null, null, [])
        return
      }

      const tripIds = orgTrips.map(t => t.id)
      const { start, end } = getDateRange()

      // Determine active trip IDs: empty array means all trips
      const activeTripIds = selectedTripIds.length === 0 ? tripIds : selectedTripIds

      // Get funnel data via RPC (server-side aggregation)
      const { data: funnelData, error: funnelError } = await supabase
        .rpc('get_analytics_funnel', {
          p_trip_ids: activeTripIds,
          p_start_date: start,
          p_end_date: end
        })

      if (funnelError) {
        console.error('Error loading funnel analytics:', funnelError)
        setError('Fout bij het laden van funnel analytics')
        return
      }

      // Get device data via RPC (server-side aggregation)
      const { data: deviceData, error: deviceError } = await supabase
        .rpc('get_analytics_devices', {
          p_trip_ids: activeTripIds,
          p_start_date: start,
          p_end_date: end
        })

      if (deviceError) {
        console.error('Error loading device analytics:', deviceError)
        setError('Fout bij het laden van device analytics')
        return
      }

      // Get all bookings for this organisation (for heatmap - smaller dataset)
      const { data: bookings, error: bookingsError } = await supabase
        .from('bookings')
        .select('id, created_at, trip_id, booking_status')
        .eq('organisation_id', user.organisatie_id)
        .in('trip_id', activeTripIds)
        .in('booking_status', ['confirmed', 'cancelled']) // Exclude pending bookings
        .order('created_at', { ascending: false })

      if (bookingsError) {
        console.error('Error loading bookings:', bookingsError)
        // Don't fail completely, just log the error
      }

      setAllBookings(bookings || [])
      
      // Calculate analytics from RPC data
      calculateAnalyticsFromRPC(funnelData || [], deviceData || [], bookings || [])
    } catch (error: any) {
      console.error('Error loading analytics:', error)
      setError(error.message || 'Er is een fout opgetreden bij het laden van de analytics')
    } finally {
      setLoading(false)
    }
  }

  // New function to calculate analytics from RPC data (server-side aggregated)
  const calculateAnalyticsFromRPC = (
    funnelData: Array<{ event_type: string; unique_sessions: number }> | null,
    deviceData: Array<{ device_type: string; unique_sessions: number }> | null,
    bookings: any[] = []
  ) => {
    const { start, end } = getDateRange()

    // Filter bookings by date range (trip filtering is already done server-side)
    const filteredBookings = bookings.filter(booking => {
      const bookingDate = new Date(booking.created_at)
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end)
      return isWithinDateRange
    })

    // Map RPC funnel data to counts object for easy access
    const eventCounts: Record<string, number> = {}
    if (funnelData) {
      funnelData.forEach((row) => {
        eventCounts[row.event_type] = row.unique_sessions || 0
      })
    }

    // Calculate main funnel metrics (backwards compatible)
    const views = eventCounts.view_page || 0
    const funnel = {
      views: views,
      interactions: eventCounts.interaction_persons || 0,
      checkouts: eventCounts.step2_details || 0,
      sales: filteredBookings.length, // Use real bookings
    }

    // Calculate granular funnel steps
    const persons = eventCounts.interaction_persons || 0
    const rooms = eventCounts.interaction_rooms || 0
    const step1Completed = eventCounts.step_1_completed || 0
    const detailsForm = eventCounts.interaction_details_form || 0
    const paymentMethod = eventCounts.interaction_payment_method || 0
    
    // NEW: Click on "Book" - measure intent (click_book or purchase_attempt)
    const clickBook = (eventCounts.click_book || 0) + (eventCounts.purchase_attempt || 0)
    
    // UPDATE: Use real bookings for completed bookings
    const completedBookings = filteredBookings.length

    // Build funnel steps - ALL percentages relative to views (Stap 1)
    // This creates the funnel shape (wide at top, narrow at bottom)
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
        label: 'Klik op "Boeken"',
        count: clickBook,
        percentage: views > 0 ? parseFloat(((clickBook / views) * 100).toFixed(2)) : 0,
      },
      {
        label: 'Boeking voltooid',
        count: completedBookings,
        percentage: views > 0 ? parseFloat(((completedBookings / views) * 100).toFixed(2)) : 0,
      },
    ]

    // Secondary stats (optional engagement)
    const secondaryStats = {
      extras: eventCounts.interaction_extras || 0,
      paymentSchedule: eventCounts.interaction_payment_schedule || 0,
      paymentMethod: eventCounts.interaction_payment_method || 0,
    }

    // Map RPC device data to device distribution
    const deviceCounts = { mobile: 0, desktop: 0, tablet: 0 }
    if (deviceData) {
      deviceData.forEach((row) => {
        if (row.device_type === 'mobile') deviceCounts.mobile = row.unique_sessions || 0
        else if (row.device_type === 'desktop') deviceCounts.desktop = row.unique_sessions || 0
        else if (row.device_type === 'tablet') deviceCounts.tablet = row.unique_sessions || 0
      })
    }

    // Calculate conversion rate
    const conversionRate = views > 0 
      ? (completedBookings / views) * 100 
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
    // Reload analytics when filters change
    if (user?.organisatie_id) {
      loadAnalytics()
    }
  }, [user, dateRange, customStartDate, customEndDate, selectedTripIds])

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

  // Heatmap data calculation - Use real bookings, not events
  const heatmapData = useMemo(() => {
    const { start, end } = getDateRange()
    
    // Filter bookings by date range and trip
    const filteredBookings = allBookings.filter(booking => {
      const bookingDate = new Date(booking.created_at)
      const isWithinDateRange = bookingDate >= new Date(start) && bookingDate <= new Date(end)
      const matchesTrip = selectedTripIds.length === 0 || selectedTripIds.includes(booking.trip_id)
      return isWithinDateRange && matchesTrip
    })

    // Initialize matrix: 7 days (rows) x 24 hours (columns)
    const matrix: number[][] = Array(7).fill(null).map(() => Array(24).fill(0))
    
    // Day names (Monday = 0, Sunday = 6)
    const dayNames = ['Ma', 'Di', 'Wo', 'Do', 'Vr', 'Za', 'Zo']
    
    // Process each booking
    filteredBookings.forEach(booking => {
      const date = new Date(booking.created_at)
      // getDay() returns 0=Sunday, 1=Monday, ..., 6=Saturday
      // Convert to: 0=Monday, 1=Tuesday, ..., 6=Sunday
      let dayIndex = date.getDay() - 1
      if (dayIndex < 0) dayIndex = 6 // Sunday becomes 6
      
      const hour = date.getHours() // 0-23
      
      matrix[dayIndex][hour]++
    })
    
    // Find max count for color intensity
    const maxCount = Math.max(...matrix.flat(), 1)
    
    return {
      matrix,
      dayNames,
      maxCount,
    }
  }, [allBookings, dateRange, customStartDate, customEndDate, selectedTripIds])

  // Helper to get color class based on count
  const getHeatmapColor = (count: number, maxCount: number): string => {
    if (count === 0) return 'bg-gray-50'
    
    const ratio = count / maxCount
    
    if (ratio >= 0.8) return 'bg-red-600'
    if (ratio >= 0.6) return 'bg-red-500'
    if (ratio >= 0.4) return 'bg-red-400'
    if (ratio >= 0.2) return 'bg-red-300'
    return 'bg-red-100'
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
            <div className="w-[300px]">
              <MultiSelect
                options={trips.map(trip => ({
                  value: trip.id,
                  label: trip.reisnaam
                }))}
                selectedValues={selectedTripIds}
                onChange={setSelectedTripIds}
                placeholder="Alle reizen"
                singularLabel="reis"
                pluralLabel="reizen"
              />
            </div>
            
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
              <div className="w-full">
                <FunnelStepsList 
                  steps={analyticsData.funnelSteps}
                  secondaryStats={analyticsData.secondaryStats}
                  roomsCount={analyticsData.funnelSteps.find(s => s.label === 'Kamer Selectie')?.count || 0}
                />
              </div>
            </div>

            {/* Heatmap Section */}
            <div className="mb-8">
              <div className="bg-white rounded-xl shadow-sm p-6">
                <SectionTitle title="Boekingsmomenten (Heatmap)" className="mb-6" />
                <div className="overflow-x-auto">
                  <div className="inline-block min-w-full">
                    {/* Hour labels (top row) */}
                    <div className="grid grid-cols-[80px_repeat(24,1fr)] gap-1 mb-2">
                      <div className="text-sm text-gray-500 font-medium"></div>
                      {Array.from({ length: 24 }, (_, i) => (
                        <div 
                          key={i} 
                          className="text-sm text-gray-500 text-center font-medium"
                        >
                          {i.toString().padStart(2, '0')}
                        </div>
                      ))}
                    </div>
                    
                    {/* Heatmap cells */}
                    {heatmapData.dayNames.map((dayName, dayIndex) => (
                      <div 
                        key={dayIndex} 
                        className="grid grid-cols-[80px_repeat(24,1fr)] gap-1 mb-1"
                      >
                        {/* Day label */}
                        <div className="text-sm text-gray-700 font-medium flex items-center">
                          {dayName}
                        </div>
                        
                        {/* Hour cells */}
                        {Array.from({ length: 24 }, (_, hour) => {
                          const count = heatmapData.matrix[dayIndex][hour]
                          const colorClass = getHeatmapColor(count, heatmapData.maxCount)
                          // Determine text color: white for dark cells (red-500, red-600), gray for light cells
                          const textColor = colorClass.includes('red-500') || colorClass.includes('red-600') 
                            ? 'text-white' 
                            : 'text-gray-700'
                          const dayFullName = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'][dayIndex]
                          const tooltip = `${dayFullName} ${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00: ${count} ${count === 1 ? 'boeking' : 'boekingen'}`
                          
                          return (
                            <div
                              key={hour}
                              className={`${colorClass} min-w-[30px] min-h-[30px] rounded-sm border border-gray-200 flex items-center justify-center text-sm font-medium ${textColor} cursor-pointer hover:opacity-80 transition-opacity`}
                              title={tooltip}
                            >
                              {count > 0 && count <= 9 ? count : count > 9 ? '9+' : ''}
                            </div>
                          )
                        })}
                      </div>
                    ))}
                  </div>
                </div>
                
                {/* Legend */}
                <div className="mt-6 flex items-center justify-center gap-4 text-xs text-gray-600">
                  <span>Minder</span>
                  <div className="flex gap-1">
                    <div className="w-4 h-4 bg-gray-50 border border-gray-200 rounded-sm"></div>
                    <div className="w-4 h-4 bg-red-100 border border-gray-200 rounded-sm"></div>
                    <div className="w-4 h-4 bg-red-300 border border-gray-200 rounded-sm"></div>
                    <div className="w-4 h-4 bg-red-400 border border-gray-200 rounded-sm"></div>
                    <div className="w-4 h-4 bg-red-500 border border-gray-200 rounded-sm"></div>
                    <div className="w-4 h-4 bg-red-600 border border-gray-200 rounded-sm"></div>
                  </div>
                  <span>Meer</span>
                </div>
              </div>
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
