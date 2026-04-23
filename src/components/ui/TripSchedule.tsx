'use client';

import 'dayjs/locale/nl';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';

import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';

import ActivityEditModal from '@/components/modals/ActivityEditModal';

dayjs.extend(isSameOrAfter);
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

async function fetchScheduleActivities(tripId: string): Promise<Activity[]> {
  const response = await fetch(`/api/trips/${tripId}/schedule`);
  if (!response.ok) {
    throw new Error('Failed to fetch activities');
  }
  const data = await response.json();
  return data.activities || [];
}

async function createActivity(
  tripId: string,
  newActivity: Omit<Activity, 'id'>,
): Promise<Activity> {
  const response = await fetch(`/api/trips/${tripId}/schedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...newActivity, reis_id: tripId }),
  });
  if (!response.ok) {
    throw new Error('Failed to create activity');
  }
  const data = await response.json();
  return data.activity;
}

async function updateActivity(tripId: string, activity: Activity): Promise<void> {
  const response = await fetch(`/api/trips/${tripId}/schedule/${activity.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(activity),
  });
  if (!response.ok) {
    throw new Error('Failed to update activity');
  }
}

async function deleteActivity(tripId: string, activityId: string): Promise<void> {
  const response = await fetch(`/api/trips/${tripId}/schedule/${activityId}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    throw new Error('Failed to delete activity');
  }
}

function generateDays(startDate: string, endDate: string, activities: Activity[]): DayActivities[] {
  const days: DayActivities[] = [];
  const end = dayjs(endDate);
  let current = dayjs(startDate);
  let dayNumber = 1;

  while (current.isSame(end, 'day') || current.isBefore(end, 'day')) {
    const dateStr = current.format('YYYY-MM-DD');
    const dayActivities = activities
      .filter((activity) => activity.datum === dateStr)
      .sort((activityA, activityB) => activityA.tijd.localeCompare(activityB.tijd));

    days.push({
      date: dateStr,
      dayNumber,
      dayName: current.format('dddd'),
      formattedDate: current.format('DD MMMM YYYY'),
      activities: dayActivities,
    });

    current = current.add(1, 'day');
    dayNumber++;
  }

  return days;
}

function DayHeader({
  day,
  isExpanded,
  tripStatus,
  onToggle,
  onCreateActivity,
}: {
  day: DayActivities;
  isExpanded: boolean;
  tripStatus?: string;
  onToggle: () => void;
  onCreateActivity: () => void;
}) {
  return (
    <div
      className="flex cursor-pointer items-center justify-between p-4 transition-colors hover:bg-gray-50"
      onClick={onToggle}
    >
      <h3 className="text-lg-custom font-semibold text-gray-800">
        Dag {day.dayNumber} - {day.dayName} {day.formattedDate}
      </h3>
      <div className="flex items-center space-x-3">
        {isExpanded && tripStatus !== 'gearchiveerd' && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCreateActivity();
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
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </div>
    </div>
  );
}

function ActivityRow({
  activity,
  isEven,
  onEdit,
}: {
  activity: Activity;
  isEven: boolean;
  onEdit: () => void;
}) {
  return (
    <div
      className={`flex items-center gap-2 border-b border-gray-100 py-4 ${isEven ? 'bg-yellow-50' : 'bg-white'} transition-colors hover:bg-gray-50`}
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
        <button onClick={onEdit} className="text-yellow-400 hover:text-yellow-500">
          <Image src="/icons/Arrow_icon.png" alt="Bewerk activiteit" width={40} height={40} />
        </button>
      </div>
    </div>
  );
}

function ScheduleLoading() {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="flex items-center justify-center py-8">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
        <span className="ml-3 text-gray-600">Reisschema laden...</span>
      </div>
    </div>
  );
}

function ScheduleEmpty() {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <p className="py-8 text-center text-gray-500">Geen reisschema beschikbaar</p>
    </div>
  );
}

function ScheduleError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="py-8 text-center">
        <p className="mb-4 text-red-600">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
        >
          Opnieuw proberen
        </button>
      </div>
    </div>
  );
}

const ACTIVITY_TABLE_COLUMNS = [
  'Tijd',
  'Activiteit',
  '',
  'Omschrijving',
  'Opmerkingen',
  '',
] as const;
const ACTIVITY_TABLE_WIDTHS = [
  'w-[100px]',
  'w-[200px]',
  'w-[10px]',
  'w-[500px]',
  'w-[475px]',
  'w-[80px]',
] as const;

function ActivityTableHeader() {
  return (
    <div className="flex gap-2 border-b border-gray-200 py-4 text-lg font-medium text-gray-700">
      {ACTIVITY_TABLE_COLUMNS.map((column, index) => (
        <div
          key={index}
          className={`flex ${ACTIVITY_TABLE_WIDTHS[index]} items-center justify-center`}
        >
          {column}
        </div>
      ))}
    </div>
  );
}

function DayContent({
  day,
  onEditActivity,
}: {
  day: DayActivities;
  onEditActivity: (activity: Activity) => void;
}) {
  if (day.activities.length === 0) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-500">Er zijn geen groepsactiviteiten gepland voor deze dag</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <ActivityTableHeader />
      {day.activities.map((activity, index) => (
        <ActivityRow
          key={activity.id}
          activity={activity}
          isEven={index % 2 === 0}
          onEdit={() => onEditActivity(activity)}
        />
      ))}
    </div>
  );
}

function useScheduleActivities(tripId: string) {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadActivities = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await fetchScheduleActivities(tripId);
      setActivities(result);
    } catch (err: unknown) {
      console.error('Error fetching activities:', err);
      setError('Er is een fout opgetreden bij het ophalen van het reisschema');
    } finally {
      setLoading(false);
    }
  }, [tripId]);

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const handleSaveNewActivity = async (newActivity: Omit<Activity, 'id'>) => {
    const created = await createActivity(tripId, newActivity);
    setActivities((prev) => [...prev, created]);
  };

  const handleSaveActivity = async (updatedActivity: Activity) => {
    await updateActivity(tripId, updatedActivity);
    setActivities((prev) =>
      prev.map((item) => (item.id === updatedActivity.id ? updatedActivity : item)),
    );
  };

  const handleDeleteActivity = async (activityId: string) => {
    await deleteActivity(tripId, activityId);
    setActivities((prev) => prev.filter((item) => item.id !== activityId));
  };

  return {
    activities,
    loading,
    error,
    loadActivities,
    handleSaveNewActivity,
    handleSaveActivity,
    handleDeleteActivity,
  };
}

interface ScheduleModalsProps {
  showEditModal: boolean;
  setShowEditModal: (show: boolean) => void;
  selectedActivity: Activity | null;
  setSelectedActivity: (activity: Activity | null) => void;
  showCreateModal: boolean;
  setShowCreateModal: (show: boolean) => void;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  onSave: (activity: Activity) => Promise<void>;
  onDelete: (activityId: string) => Promise<void>;
  onCreate: (activity: Omit<Activity, 'id'>) => Promise<void>;
}

function ScheduleModals({
  showEditModal,
  setShowEditModal,
  selectedActivity,
  setSelectedActivity,
  showCreateModal,
  setShowCreateModal,
  selectedDate,
  setSelectedDate,
  onSave,
  onDelete,
  onCreate,
}: ScheduleModalsProps) {
  return (
    <>
      <ActivityEditModal
        isOpen={showEditModal}
        onClose={() => {
          setShowEditModal(false);
          setSelectedActivity(null);
        }}
        activity={selectedActivity}
        onSave={onSave}
        onDelete={onDelete}
      />
      <ActivityEditModal
        isOpen={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setSelectedDate('');
        }}
        activity={null}
        onSave={() => {}}
        onDelete={() => {}}
        onCreate={onCreate}
        isCreateMode={true}
        selectedDate={selectedDate}
      />
    </>
  );
}

function useTripScheduleUI() {
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [showEditModal, setShowEditModal] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string>('');

  const toggleDay = (date: string) => {
    const next = new Set(expandedDays);
    if (next.has(date)) {
      next.delete(date);
    } else {
      next.add(date);
    }
    setExpandedDays(next);
  };

  return {
    expandedDays,
    toggleDay,
    showEditModal,
    setShowEditModal,
    selectedActivity,
    setSelectedActivity,
    showCreateModal,
    setShowCreateModal,
    selectedDate,
    setSelectedDate,
  };
}

function DayList({
  days,
  ui,
  tripStatus,
}: {
  days: DayActivities[];
  ui: ReturnType<typeof useTripScheduleUI>;
  tripStatus?: string;
}) {
  return (
    <>
      {days.map((day) => (
        <div key={day.date} className="rounded-lg bg-white shadow">
          <DayHeader
            day={day}
            isExpanded={ui.expandedDays.has(day.date)}
            tripStatus={tripStatus}
            onToggle={() => ui.toggleDay(day.date)}
            onCreateActivity={() => {
              ui.setSelectedDate(day.date);
              ui.setShowCreateModal(true);
            }}
          />
          {ui.expandedDays.has(day.date) && (
            <div className="border-t border-gray-200">
              <DayContent
                day={day}
                onEditActivity={(activity) => {
                  ui.setSelectedActivity(activity);
                  ui.setShowEditModal(true);
                }}
              />
            </div>
          )}
        </div>
      ))}
    </>
  );
}

export default function TripSchedule({
  tripId,
  startDate,
  endDate,
  tripStatus,
}: TripScheduleProps) {
  const schedule = useScheduleActivities(tripId);
  const ui = useTripScheduleUI();

  if (schedule.loading) {
    return <ScheduleLoading />;
  }
  if (schedule.error) {
    return <ScheduleError error={schedule.error} onRetry={schedule.loadActivities} />;
  }

  const days = generateDays(startDate, endDate, schedule.activities);
  if (days.length === 0) {
    return <ScheduleEmpty />;
  }

  return (
    <div className="space-y-20">
      <DayList days={days} ui={ui} tripStatus={tripStatus} />
      <ScheduleModals
        showEditModal={ui.showEditModal}
        setShowEditModal={ui.setShowEditModal}
        selectedActivity={ui.selectedActivity}
        setSelectedActivity={ui.setSelectedActivity}
        showCreateModal={ui.showCreateModal}
        setShowCreateModal={ui.setShowCreateModal}
        selectedDate={ui.selectedDate}
        setSelectedDate={ui.setSelectedDate}
        onSave={schedule.handleSaveActivity}
        onDelete={schedule.handleDeleteActivity}
        onCreate={schedule.handleSaveNewActivity}
      />
    </div>
  );
}
