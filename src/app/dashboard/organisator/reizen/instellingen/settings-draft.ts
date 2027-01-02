import { appAccessDraftOf, readAppAccessDraft } from '@/lib/helpers/app-access-setting';
import { formatDuration, parseDuration } from '@/lib/helpers/duration-input';
import { paymentReminderDaysOrDefault } from '@/lib/helpers/payment-reminder-days';
import { firstNightCutoff } from '@/lib/utils/hotel-night';
import { isRoomCountMode } from '@/lib/utils/room-count-mode';
import {
  DEFAULT_TRIP_SCHEDULE_SETTINGS,
  type RoomCountMode,
  type ScheduleDurationKey,
  tripScheduleColumnsOf,
  type TripScheduleSettings,
  tripScheduleSettingsOf,
} from '@/lib/utils/trip-schedule-settings';

import type { AppAccessDraft } from '@/lib/helpers/app-access-setting';
import type { TripSettings } from '@/lib/types';
import type { DefaultAppAccessMode } from '@/lib/types/app-access';

const DEFAULT_APP_STOP_DAYS = 14;

/** The fields of the card "Tijden in het reisschema", as typed. */
export interface ScheduleDraft {
  durations: Record<ScheduleDurationKey, string>;
  intercityDepartureTime: string;
  firstNightCutoff: string;
}

export interface SettingsDraft extends ScheduleDraft {
  roomCountMode: RoomCountMode;
  maxGroupSize: number;
  paymentReminderDays: number;
  surveyDays: number;
  appStopDays: number;
  access: AppAccessDraft<DefaultAppAccessMode>;
  notifyOnScheduleChange: boolean;
}

/** False while the backend does not have the columns of card #853 yet. */
export function hasScheduleColumns(row: TripSettings): boolean {
  return row.arrival_transfer_after_landing_minutes !== undefined;
}

export function scheduleDraftOf(schedule: TripScheduleSettings): ScheduleDraft {
  const { intercityDepartureTime, firstNightCutoff: cutoff, ...minutes } = schedule;
  const durations = Object.fromEntries(
    Object.entries(minutes).map(([key, value]) => [key, formatDuration(value)]),
  ) as Record<ScheduleDurationKey, string>;
  return { durations, intercityDepartureTime, firstNightCutoff: cutoff };
}

function roomCountModeOf(row: TripSettings): RoomCountMode {
  if (isRoomCountMode(row.room_count_mode)) {
    return row.room_count_mode;
  }
  // Without the column every trip has fixed numbers, so that is what is shown.
  return hasScheduleColumns(row) ? 'from_bookings' : 'fixed';
}

export function settingsDraftOf(row: TripSettings): SettingsDraft {
  return {
    ...scheduleDraftOf(tripScheduleSettingsOf(row)),
    roomCountMode: roomCountModeOf(row),
    maxGroupSize: row.max_group_size,
    paymentReminderDays: paymentReminderDaysOrDefault(row.payment_reminder_days_before_departure),
    surveyDays: row.send_survey_days_after_trip,
    appStopDays: row.auto_deactivate_pilgrims_days_after_trip ?? DEFAULT_APP_STOP_DAYS,
    access: appAccessDraftOf(row),
    notifyOnScheduleChange: row.notify_on_schedule_change,
  };
}

/** The draft as times; a field that cannot be read keeps the value of `fallback`. */
export function scheduleOfDraft(
  draft: ScheduleDraft,
  fallback: TripScheduleSettings = DEFAULT_TRIP_SCHEDULE_SETTINGS,
): TripScheduleSettings {
  const schedule = { ...fallback };
  (Object.keys(draft.durations) as ScheduleDurationKey[]).forEach((key) => {
    schedule[key] = parseDuration(draft.durations[key]) ?? fallback[key];
  });
  schedule.intercityDepartureTime =
    draft.intercityDepartureTime || DEFAULT_TRIP_SCHEDULE_SETTINGS.intercityDepartureTime;
  schedule.firstNightCutoff = firstNightCutoff(draft.firstNightCutoff);
  return schedule;
}

export function isSavableDraft(draft: SettingsDraft): boolean {
  return (
    Object.values(draft.durations).every((text) => parseDuration(text) !== null) &&
    readAppAccessDraft(draft.access, undefined) !== null
  );
}

function scheduleUpdateOf(draft: SettingsDraft, row: TripSettings): Partial<TripSettings> {
  if (!hasScheduleColumns(row)) {
    return {};
  }
  return {
    ...tripScheduleColumnsOf(scheduleOfDraft(draft)),
    room_count_mode: draft.roomCountMode,
  };
}

/** What to save; null: the app access days are not valid. */
export function settingsUpdateOf(
  draft: SettingsDraft,
  row: TripSettings,
): Partial<TripSettings> | null {
  const access = readAppAccessDraft(draft.access, row.show_schedule_days_before_departure);
  if (!access) {
    return null;
  }
  return {
    max_group_size: draft.maxGroupSize,
    notify_on_schedule_change: draft.notifyOnScheduleChange,
    app_access_mode: access.mode,
    show_schedule_days_before_departure: access.daysBefore,
    send_survey_days_after_trip: draft.surveyDays,
    auto_deactivate_pilgrims_days_after_trip: draft.appStopDays,
    payment_reminder_days_before_departure: draft.paymentReminderDays,
    first_night_cutoff_time: firstNightCutoff(draft.firstNightCutoff),
    ...scheduleUpdateOf(draft, row),
  };
}
