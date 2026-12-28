'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import dayjs from 'dayjs';
import isSameOrAfter from 'dayjs/plugin/isSameOrAfter';

import { formatDateOnly } from '@/lib/utils/time-zone/date-only';
import { activityInstantMs } from '@/lib/utils/time-zone/place-time';
import ActivityEditModal from '@/components/modals/ActivityEditModal';
import ActivityTime from '@/components/time-zone/ActivityTime';
import {
  useCreateActivity,
  useDeleteActivity,
  useTripSchedule,
  useUpdateActivity,
} from '@/hooks/queries/useTrips';
import { useAppLocale } from '@/hooks/useAppLocale';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { StayZoneSource } from '@/lib/utils/time-zone/stay-zone';

dayjs.extend(isSameOrAfter);

interface Activity {
  id: string;
  trip_id: string;
  date: string;
  time: string;
  name: string;
  description: string;
  is_manual?: boolean;
  deadline_time?: string | null;
  /** IANA zone of the place where the activity happens; null for old data. */
  time_zone?: string | null;
  /** Category ("Vlucht" for a flight item, shown on the airport clock). */
  activity_type?: string;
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
  /** The trip's accommodations, for the zone hint of the activity form. */
  accommodations?: StayZoneSource[];
}

function compareByInstant(first: Activity, second: Activity): number {
  return (
    activityInstantMs(first.date, first.time, first.time_zone) -
    activityInstantMs(second.date, second.time, second.time_zone)
  );
}

function generateDays(
  range: { startDate: string; endDate: string; locale: EnabledLocale },
  activities: Activity[],
): DayActivities[] {
  const { startDate, endDate, locale } = range;
  const days: DayActivities[] = [];
  const end = dayjs(endDate);
  let current = dayjs(startDate);
  let dayNumber = 1;

  while (current.isSame(end, 'day') || current.isBefore(end, 'day')) {
    const dateStr = current.format('YYYY-MM-DD');
    const dayActivities = activities
      .filter((activity) => activity.date === dateStr)
      .sort(compareByInstant);

    days.push({
      date: dateStr,
      dayNumber,
      dayName: formatDateOnly(dateStr, { weekday: 'long' }, locale),
      formattedDate: formatDateOnly(
        dateStr,
        { day: '2-digit', month: 'long', year: 'numeric' },
        locale,
      ),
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
  const translate = useTranslations('trips.schedule');
  return (
    <div
      className="flex cursor-pointer items-center justify-between p-4 transition-colors hover:bg-gray-50"
      onClick={onToggle}
    >
      <h3 className="text-lg-custom font-semibold text-gray-800">
        {translate('day', {
          number: day.dayNumber,
          dayName: day.dayName,
          date: day.formattedDate,
        })}
      </h3>
      <div className="flex items-center space-x-3">
        {isExpanded && tripStatus !== 'archived' && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onCreateActivity();
            }}
            className="rounded bg-yellow-400 px-3 py-1 text-gray-800 transition-colors hover:bg-yellow-500"
          >
            {translate('addActivity')}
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

function ActivityTimeCell({ activity }: { activity: Activity }) {
  return (
    <div className="flex w-[190px] min-w-[6.5rem] items-center justify-center text-center text-lg text-gray-900">
      <ActivityTime
        activityType={activity.activity_type}
        date={activity.date}
        time={activity.time}
        zone={activity.time_zone}
        deadlineTime={activity.deadline_time}
        className="flex flex-col items-center"
      />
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
  const translate = useTranslations('trips.schedule');
  return (
    <div
      className={`flex items-center gap-2 border-b border-gray-100 py-4 ${isEven ? 'bg-yellow-50' : 'bg-white'} transition-colors hover:bg-gray-50`}
    >
      <ActivityTimeCell activity={activity} />
      <div
        dir="auto"
        className="flex w-[200px] items-center justify-center text-center text-lg text-gray-900"
      >
        {activity.name}
      </div>
      <div className="w-[10px]"></div>
      <div
        dir="auto"
        className="flex w-[885px] items-center justify-center text-center text-lg text-gray-900"
      >
        {activity.description}
      </div>
      <div className="flex w-[80px] items-center justify-center">
        <button onClick={onEdit} className="text-yellow-400 hover:text-yellow-500">
          <Image
            src="/icons/Arrow_icon.png"
            alt={translate('editActivity')}
            width={40}
            height={40}
            className="rtl:-scale-x-100"
          />
        </button>
      </div>
    </div>
  );
}

function ScheduleLoading() {
  const translate = useTranslations('trips.schedule');
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="flex items-center justify-center py-8">
        <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-yellow-400"></div>
        <span className="ms-3 text-gray-600">{translate('loading')}</span>
      </div>
    </div>
  );
}

function ScheduleEmpty() {
  const translate = useTranslations('trips.schedule');
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <p className="py-8 text-center text-gray-500">{translate('empty')}</p>
    </div>
  );
}

function ScheduleError({ error, onRetry }: { error: string; onRetry: () => void }) {
  const translateCommon = useTranslations('common.actions');
  return (
    <div className="rounded-lg bg-white p-6 shadow">
      <div className="py-8 text-center">
        <p className="mb-4 text-red-600">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500"
        >
          {translateCommon('retry')}
        </button>
      </div>
    </div>
  );
}

const ACTIVITY_TABLE_COLUMNS = ['time', 'activity', '', 'description', ''] as const;
const ACTIVITY_TABLE_WIDTHS = [
  'w-[190px] min-w-[6.5rem]',
  'w-[200px]',
  'w-[10px]',
  'w-[885px]',
  'w-[80px]',
] as const;

function ActivityTableHeader() {
  const translate = useTranslations('trips.schedule.columns');
  return (
    <div className="flex gap-2 border-b border-gray-200 py-4 text-lg font-medium text-gray-700">
      {ACTIVITY_TABLE_COLUMNS.map((column, index) => (
        <div
          key={index}
          className={`flex ${ACTIVITY_TABLE_WIDTHS[index]} items-center justify-center`}
        >
          {column && translate(column)}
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
  const translate = useTranslations('trips.schedule');
  if (day.activities.length === 0) {
    return (
      <div className="p-6 text-center">
        <p className="text-gray-500">{translate('noActivities')}</p>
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
  const translate = useTranslations('trips.schedule');
  const scheduleQuery = useTripSchedule(tripId);
  const createActivity = useCreateActivity(tripId);
  const updateActivity = useUpdateActivity(tripId);
  const deleteActivity = useDeleteActivity(tripId);

  // fetchTripSchedule returns null when there are no activities; the schedule
  // view expects an array, so fall back to [] (matches the old `|| []`).
  const activities: Activity[] = scheduleQuery.data ?? [];

  const handleSaveNewActivity = async (newActivity: Omit<Activity, 'id'>) => {
    await createActivity.mutateAsync(newActivity);
  };

  const handleSaveActivity = async (updatedActivity: Activity) => {
    await updateActivity.mutateAsync(updatedActivity);
  };

  const handleDeleteActivity = async (activityId: string) => {
    await deleteActivity.mutateAsync(activityId);
  };

  return {
    activities,
    loading: scheduleQuery.isPending,
    error: scheduleQuery.error ? translate('loadFailed') : null,
    loadActivities: scheduleQuery.refetch,
    handleSaveNewActivity,
    handleSaveActivity,
    handleDeleteActivity,
  };
}

interface ScheduleModalsProps {
  tripId: string;
  stays: StayZoneSource[];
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
  tripId,
  stays,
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
        tripId={tripId}
        stays={stays}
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
        tripId={tripId}
        stays={stays}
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
  accommodations = [],
}: TripScheduleProps) {
  const schedule = useScheduleActivities(tripId);
  const ui = useTripScheduleUI();
  const locale = useAppLocale();

  if (schedule.loading) {
    return <ScheduleLoading />;
  }
  if (schedule.error) {
    return <ScheduleError error={schedule.error} onRetry={schedule.loadActivities} />;
  }

  const days = generateDays({ startDate, endDate, locale }, schedule.activities);
  if (days.length === 0) {
    return <ScheduleEmpty />;
  }

  return (
    <div className="space-y-20">
      <DayList days={days} ui={ui} tripStatus={tripStatus} />
      <ScheduleModals
        tripId={tripId}
        stays={accommodations}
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
