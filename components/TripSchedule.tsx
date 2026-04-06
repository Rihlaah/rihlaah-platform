'use client';

import 'dayjs/locale/nl';

import { useEffect,useState } from 'react';

import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';

import ActivityEditModal from './ui/ActivityEditModal';

// Extend dayjs with plugins
dayjs.extend(isSameOrAfter);

// Set Dutch locale for dayjs
dayjs.locale('nl');

interface Activity {
  id: string;
  reis_id: string;
  datum: string;
  tijd: string;
  naam: string;
  omschrijving: string;
  opmerkingen?: string;
  is_manual?: boolean;
}

interface DayActivities {
  date: string;
  dayNumber: number;
  dayName: string;
  formattedDate: string;
  activities: Activity[];
}

interface TripScheduleProps {
  tripId: string;
  startDate: string;
  endDate: string;
  tripStatus?: string;
}

export default function TripSchedule({
  tripId,
  startDate,
  endDate,
  tripStatus,
}: TripScheduleProps) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');

  useEffect(() => {
    fetchActivities();
  }, [tripId]);

  const fetchActivities = async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const response = await fetch(`/api/trips/${tripId}/schedule`);

      if (!response.ok) {
        throw new Error('Failed to fetch activities');
      }

      const data = await response.json();
      setActivities(data.activities || []);
    } catch (err) {
      console.error('Error fetching activities:', err);
      setError('Er is een fout opgetreden bij het ophalen van het reisschema');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      // Update system-generated activities
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ overwrite: true }),
      });

      const data = await response.json();

      if (data.success) {
        // Fetch all activities (including manual ones) to update the display
        await fetchActivities(false);
        console.log('Systeem-activiteiten succesvol bijgewerkt!');
      } else {
        console.error('Failed to refresh system activities:', data.error);
        setError('Er is een fout opgetreden bij het bijwerken van de systeem-activiteiten');
      }
    } catch (error) {
      console.error('Error refreshing system activities:', error);
      setError('Er is een fout opgetreden bij het bijwerken van de systeem-activiteiten');
    } finally {
      setRefreshing(false);
    }
  };

  const toggleDay = (date: string) => {
    const newExpandedDays = new Set(expandedDays);
    if (newExpandedDays.has(date)) {
      newExpandedDays.delete(date);
    } else {
      newExpandedDays.add(date);
    }
    setExpandedDays(newExpandedDays);
  };

  const handleEditActivity = (activity: Activity) => {
    setSelectedActivity(activity);
    setShowEditModal(true);
  };

  const handleCreateActivity = (date: string) => {
    setSelectedDate(date);
    setShowCreateModal(true);
  };

  const handleSaveNewActivity = async (newActivity: Omit<Activity, 'id'>) => {
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...newActivity,
          reis_id: tripId,
        }),
      });

      if (!response.ok) {
        throw new Error('Failed to create activity');
      }

      const data = await response.json();

      // Update local state
      setActivities((prev) => [...prev, data.activity]);
    } catch (error) {
      console.error('Error creating activity:', error);
      throw error;
    }
  };

  const handleSaveActivity = async (updatedActivity: Activity) => {
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule/${updatedActivity.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(updatedActivity),
      });

      if (!response.ok) {
        throw new Error('Failed to update activity');
      }

      // Update local state
      setActivities((prev) =>
        prev.map((activity) => (activity.id === updatedActivity.id ? updatedActivity : activity)),
      );
    } catch (error) {
      console.error('Error updating activity:', error);
      throw error;
    }
  };

  const handleDeleteActivity = async (activityId: string) => {
    try {
      const response = await fetch(`/api/trips/${tripId}/schedule/${activityId}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('Failed to delete activity');
      }

      // Update local state
      setActivities((prev) => prev.filter((activity) => activity.id !== activityId));
    } catch (error) {
      console.error('Error deleting activity:', error);
      throw error;
    }
  };

  const generateDays = (): DayActivities[] => {
    const days: DayActivities[] = [];
    const start = dayjs(startDate);
    const end = dayjs(endDate);
    let current = start;
    let dayNumber = 1;

    while (current.isSame(end, 'day') || current.isBefore(end, 'day')) {
      const dateStr = current.format('YYYY-MM-DD');
      const dayActivities = activities.filter((activity) => activity.datum === dateStr);

      days.push({
        date: dateStr,
        dayNumber,
        dayName: current.format('dddd'),
        formattedDate: current.format('DD MMMM YYYY'),
        activities: dayActivities.sort((a, b) => a.tijd.localeCompare(b.tijd)),
      });

      current = current.add(1, 'day');
      dayNumber++;
    }

    return days;
  };

  if (loading) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <div className="flex items-center justify-center py-8">
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
          <span className="ml-3 text-gray-600">Reisschema laden...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <div className="py-8 text-center">
          <p className="mb-4 text-red-600">{error}</p>
          <button
            onClick={() => fetchActivities()}
            className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
          >
            Opnieuw proberen
          </button>
        </div>
      </div>
    );
  }

  const days = generateDays();

  if (days.length === 0) {
    return (
      <div className="rounded-lg bg-white p-6 shadow">
        <p className="py-8 text-center text-gray-500">Geen reisschema beschikbaar</p>
      </div>
    );
  }

  return (
    <div className="space-y-20">
      {days.map((day) => {
        const isExpanded = expandedDays.has(day.date);

        return (
          <div key={day.date} className="rounded-lg bg-white shadow">
            {/* Day Header */}
            <div
              className="flex cursor-pointer items-center justify-between p-4 transition-colors hover:bg-gray-50"
              onClick={() => toggleDay(day.date)}
            >
              <h3 className="text-lg-custom font-semibold text-gray-800">
                Dag {day.dayNumber} - {day.dayName} {day.formattedDate}
              </h3>
              <div className="flex items-center space-x-3">
                {isExpanded && tripStatus !== 'gearchiveerd' && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleCreateActivity(day.date);
                    }}
                    className="rounded bg-yellow-400 px-3 py-1 text-gray-800 transition-colors hover:bg-yellow-500"
                  >
                    + Activiteit
                  </button>
                )}
                <svg
                  className={`h-5 w-5 text-gray-400 transition-transform ${isExpanded ? 'rotate-180' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 9l-7 7-7-7"
                  />
                </svg>
              </div>
            </div>

            {/* Day Content */}
            {isExpanded && (
              <div className="border-t border-gray-200">
                {day.activities.length === 0 ? (
                  <div className="p-6 text-center">
                    <p className="text-gray-500">
                      Er zijn geen groepsactiviteiten gepland voor deze dag
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    {/* Header */}
                    <div className="flex gap-2 border-b border-gray-200 py-4 text-lg font-medium text-gray-700">
                      <div className="flex w-[100px] items-center justify-center">Tijd</div>
                      <div className="flex w-[200px] items-center justify-center">Activiteit</div>
                      <div className="w-[10px]"></div>
                      <div className="flex w-[500px] items-center justify-center">Omschrijving</div>
                      <div className="flex w-[475px] items-center justify-center">Opmerkingen</div>
                      <div className="flex w-[80px] items-center justify-center"></div>
                    </div>

                    {/* Rows */}
                    {day.activities.map((activity, index) => (
                      <div
                        key={activity.id}
                        className={`flex items-center gap-2 border-b border-gray-100 py-4 ${index % 2 === 0 ? 'bg-yellow-50' : 'bg-white'} transition-colors hover:bg-gray-50`}
                      >
                        <div className="flex w-[100px] items-center justify-center text-center text-lg text-gray-900">
                          {activity.tijd.substring(0, 5)}
                        </div>
                        <div className="flex w-[200px] items-center justify-center text-center text-lg text-gray-900">
                          {activity.naam}
                        </div>
                        <div className="w-[10px]"></div>
                        <div className="flex w-[500px] items-center justify-center text-center text-lg text-gray-900">
                          {activity.omschrijving}
                        </div>
                        <div className="flex w-[475px] items-center justify-center text-center text-lg text-gray-900">
                          {activity.opmerkingen || '-'}
                        </div>
                        <div className="flex w-[80px] items-center justify-center">
                          <button
                            onClick={() => handleEditActivity(activity)}
                            className="text-yellow-400 hover:text-yellow-500"
                          >
                            <img
                              src="/icons/Arrow_icon.png"
                              alt="Bewerk activiteit"
                              className="h-[40px] w-[40px]"
                            />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Activity Edit Modal */}
      <ActivityEditModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedActivity(null);
        }}
        activity={selectedActivity}
        onSave={handleSaveActivity}
        onDelete={handleDeleteActivity}
      />

      {/* Activity Create Modal */}
      <ActivityEditModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setSelectedDate('');
        }}
        activity={null}
        onSave={() => {}} // Not used in create mode
        onDelete={() => {}} // Not used in create mode
        onCreate={handleSaveNewActivity}
        isCreateMode={true}
        selectedDate={selectedDate}
      />
    </div>
  );
}
