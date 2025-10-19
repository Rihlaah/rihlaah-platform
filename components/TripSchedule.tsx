'use client'

import { useState, useEffect } from 'react'
import dayjs from 'dayjs'
import 'dayjs/locale/nl'
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter'

// Extend dayjs with plugins
dayjs.extend(isSameOrAfter)

// Set Dutch locale for dayjs
dayjs.locale('nl')

interface Activity {
  id: string
  reis_id: string
  datum: string
  tijd: string
  naam: string
  omschrijving: string
  opmerkingen?: string
}

interface DayActivities {
  date: string
  dayNumber: number
  dayName: string
  formattedDate: string
  activities: Activity[]
}

interface TripScheduleProps {
  tripId: string
  startDate: string
  endDate: string
}

export default function TripSchedule({ tripId, startDate, endDate }: TripScheduleProps) {
  const [activities, setActivities] = useState<Activity[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetchActivities()
  }, [tripId])

  const fetchActivities = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true)
      } else {
        setLoading(true)
      }
      setError(null)
      
      const response = await fetch(`/api/trips/${tripId}/schedule`)
      
      if (!response.ok) {
        throw new Error('Failed to fetch activities')
      }

      const data = await response.json()
      setActivities(data.activities || [])
    } catch (err) {
      console.error('Error fetching activities:', err)
      setError('Er is een fout opgetreden bij het ophalen van het reisschema')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = () => {
    fetchActivities(true)
  }

  const toggleDay = (date: string) => {
    const newExpandedDays = new Set(expandedDays)
    if (newExpandedDays.has(date)) {
      newExpandedDays.delete(date)
    } else {
      newExpandedDays.add(date)
    }
    setExpandedDays(newExpandedDays)
  }

  const generateDays = (): DayActivities[] => {
    const days: DayActivities[] = []
    const start = dayjs(startDate)
    const end = dayjs(endDate)
    let current = start
    let dayNumber = 1

    while (current.isSame(end, 'day') || current.isBefore(end, 'day')) {
      const dateStr = current.format('YYYY-MM-DD')
      const dayActivities = activities.filter(activity => activity.datum === dateStr)
      
      days.push({
        date: dateStr,
        dayNumber,
        dayName: current.format('dddd'),
        formattedDate: current.format('DD MMMM YYYY'),
        activities: dayActivities.sort((a, b) => a.tijd.localeCompare(b.tijd))
      })

      current = current.add(1, 'day')
      dayNumber++
    }

    return days
  }

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="flex items-center justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-yellow-400"></div>
          <span className="ml-3 text-gray-600">Reisschema laden...</span>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <div className="text-center py-8">
          <p className="text-red-600 mb-4">{error}</p>
          <button
            onClick={fetchActivities}
            className="bg-yellow-400 text-gray-800 px-4 py-2 rounded-lg hover:bg-yellow-500 transition-colors"
          >
            Opnieuw proberen
          </button>
        </div>
      </div>
    )
  }

  const days = generateDays()

  if (days.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow p-6">
        <p className="text-gray-500 text-center py-8">Geen reisschema beschikbaar</p>
      </div>
    )
  }

  return (
    <div className="space-y-20">
      {days.map((day) => {
        const isExpanded = expandedDays.has(day.date)
        
        return (
          <div key={day.date} className="bg-white rounded-lg shadow">
            {/* Day Header */}
            <div 
              className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 transition-colors"
              onClick={() => toggleDay(day.date)}
            >
              <h3 className="text-lg-custom font-semibold text-gray-800">
                Dag {day.dayNumber} - {day.dayName} {day.formattedDate}
              </h3>
              <div className="flex items-center space-x-3">
                {isExpanded && (
                  <button className="bg-yellow-400 text-gray-800 px-3 py-1 rounded hover:bg-yellow-500 transition-colors">
                    + Activiteit
                  </button>
                )}
                <svg
                  className={`w-5 h-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </div>
            </div>

            {/* Day Content */}
            {isExpanded && (
              <div className="border-t border-gray-200">
                {day.activities.length === 0 ? (
                  <div className="p-6 text-center">
                    <p className="text-gray-500">Er zijn geen groepsactiviteiten gepland voor deze dag</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-base-custom font-medium text-gray-500 uppercase tracking-wider">
                            Tijd
                          </th>
                          <th className="px-4 py-3 text-left text-base-custom font-medium text-gray-500 uppercase tracking-wider">
                            Activiteit
                          </th>
                          <th className="px-4 py-3 text-left text-base-custom font-medium text-gray-500 uppercase tracking-wider">
                            Omschrijving
                          </th>
                          <th className="px-4 py-3 text-left text-base-custom font-medium text-gray-500 uppercase tracking-wider">
                            Opmerkingen
                          </th>
                          <th className="px-4 py-3 text-left text-base-custom font-medium text-gray-500 uppercase tracking-wider">
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {day.activities.map((activity, index) => (
                          <tr 
                            key={activity.id} 
                            className={`${index % 2 === 0 ? 'bg-yellow-50' : 'bg-white'} hover:bg-gray-50 transition-colors`}
                          >
                            <td className="px-4 py-4 whitespace-nowrap text-lg-custom font-medium text-gray-900">
                              {activity.tijd.substring(0, 5)}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap text-lg-custom text-gray-900">
                              {activity.naam}
                            </td>
                            <td className="px-4 py-4 text-lg-custom text-gray-900">
                              {activity.omschrijving}
                            </td>
                            <td className="px-4 py-4 text-lg-custom text-gray-500">
                              {activity.opmerkingen || '-'}
                            </td>
                            <td className="px-4 py-4 whitespace-nowrap text-right text-lg-custom font-medium">
                              <svg
                                className="w-4 h-4 text-gray-400 cursor-pointer hover:text-gray-600"
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                              </svg>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
