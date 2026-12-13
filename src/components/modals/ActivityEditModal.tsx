'use client';

import 'dayjs/locale/nl';

import { useEffect, useState } from 'react';

import dayjs from 'dayjs';

import { useActivityFormZone } from '@/hooks/useActivityFormZone';

import ActivityTimeZoneRow, { ActivityDeadlineZoneNote } from './ActivityTimeZoneRow';
import StandardModal from './StandardModal';

import type { StayZone, StayZoneSource } from '@/lib/utils/time-zone/stay-zone';

// Set Dutch locale for dayjs
dayjs.locale('nl');

interface Activity {
  id: string;
  trip_id: string;
  date: string;
  time: string;
  name: string;
  description: string;
  is_manual?: boolean;
  activity_type?: string;
  deadline_time?: string | null;
  /** IANA zone of the place where the activity happens. */
  time_zone?: string | null;
  send_notification?: boolean;
  show_in_schedule?: boolean;
  response_type?: string | null;
  target_group?: string | null;
}

interface ActivityEditModalProps {
  isOpen: boolean;
  onClose: () => void;
  activity: Activity | null;
  onSave: (updatedActivity: Activity) => void;
  onDelete: (activityId: string) => void;
  onCreate?: (newActivity: Omit<Activity, 'id'>) => void;
  isCreateMode?: boolean;
  selectedDate?: string;
  tripId?: string;
  /** The trip's accommodations: the zone of the stay on the activity date feeds the Tijdzone hint. */
  stays?: StayZoneSource[];
}

const ACTIVITY_TYPES = [
  { value: 'Actie', label: 'Actie' },
  { value: 'Vlucht', label: 'Vlucht' },
  { value: 'Verblijf', label: 'Verblijf' },
  { value: 'Transport', label: 'Transport' },
  { value: 'Excursie', label: 'Excursie' },
];

const REACTIE_TYPES = [
  { value: 'no_response', label: 'Geen reactie vereist' },
  { value: 'mark_read', label: 'Markeren als gelezen' },
  { value: 'mark_done', label: 'Markeren als gedaan' },
  { value: 'confirm_presence', label: 'Aanwezigheid bevestigen' },
  { value: 'participation_choice', label: 'Deelnamekeuze' },
];

interface DoelgroepOption {
  value: string;
  label: string;
}

const BASE_DOELGROEP_OPTIONS: DoelgroepOption[] = [
  { value: 'all', label: 'Alle pelgrims' },
  { value: 'men', label: 'Mannen' },
  { value: 'women', label: 'Vrouwen' },
  { value: 'extra_care', label: 'Extra begeleiding' },
];

function buildDoelgroepOptions(groups: { id: string; group_name: string }[]): DoelgroepOption[] {
  const options = [...BASE_DOELGROEP_OPTIONS];
  for (const group of groups) {
    options.push(
      { value: `group:${group.id}`, label: group.group_name },
      { value: `men_group:${group.id}`, label: `Mannen ${group.group_name}` },
      { value: `women_group:${group.id}`, label: `Vrouwen ${group.group_name}` },
    );
  }
  return options;
}

function useDoelgroepOptions(tripId?: string): DoelgroepOption[] {
  const [options, setOptions] = useState<DoelgroepOption[]>(BASE_DOELGROEP_OPTIONS);

  useEffect(() => {
    if (!tripId) {
      return;
    }

    let cancelled = false;
    fetch(`/api/trips/${tripId}/groups`)
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { groups?: { id: string; group_name: string }[] } | null) => {
        if (!cancelled && data) {
          setOptions(buildDoelgroepOptions(data.groups ?? []));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [tripId]);

  return options;
}

const DEFAULT_FORM_DATA = {
  activiteitstype: 'Actie',
  datum: '',
  starttijd: '',
  titel: '',
  description: '',
  deadline: '',
  verzendNotificatie: false,
  toonInSchema: true,
  typeReactie: 'no_response',
  target_group: 'all',
  // '' = the organiser has not picked a zone yet: the default for the form applies.
  time_zone: '',
};

type FormData = typeof DEFAULT_FORM_DATA;

const INPUT_CLASS =
  'h-10 w-full rounded-lg border border-yellow-500 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-500 focus:outline-none';

const TEXTAREA_CLASS =
  'h-[120px] w-full resize-none rounded-lg border border-yellow-500 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-500 focus:outline-none';

const CHECKBOX_CLASS =
  'h-4 w-4 rounded border-yellow-500 text-yellow-500 focus:ring-2 focus:ring-yellow-500';

function buildFormDataFromActivity(activity: Activity): FormData {
  return {
    activiteitstype: activity.activity_type || 'Actie',
    datum: activity.date,
    starttijd: activity.time.substring(0, 5),
    titel: activity.name,
    description: activity.description,
    deadline: activity.deadline_time || '',
    verzendNotificatie: activity.send_notification || false,
    toonInSchema: activity.show_in_schedule !== false,
    typeReactie: activity.response_type || 'no_response',
    target_group: activity.target_group || 'all',
    time_zone: '',
  };
}

function buildCreateActivityPayload(
  formData: FormData,
  existingActivity: Activity | null,
  timeZone: string,
): Omit<Activity, 'id'> {
  return {
    trip_id: existingActivity?.trip_id || '',
    date: formData.datum,
    time: formData.starttijd,
    name: formData.titel,
    description: formData.description,
    activity_type: formData.activiteitstype,
    deadline_time: formData.deadline || null,
    send_notification: formData.verzendNotificatie,
    show_in_schedule: formData.toonInSchema,
    response_type: formData.typeReactie,
    target_group: formData.target_group,
    time_zone: timeZone,
    is_manual: true,
  };
}

function buildUpdatedActivityPayload(
  formData: FormData,
  activity: Activity,
  timeZone: string,
): Activity {
  return {
    ...activity,
    date: formData.datum,
    time: formData.starttijd,
    name: formData.titel,
    description: formData.description,
    activity_type: formData.activiteitstype,
    deadline_time: formData.deadline || null,
    send_notification: formData.verzendNotificatie,
    show_in_schedule: formData.toonInSchema,
    response_type: formData.typeReactie,
    target_group: formData.target_group,
    time_zone: timeZone,
    is_manual: activity.is_manual !== undefined ? activity.is_manual : true,
  };
}

function useActivityFormState(
  activity: Activity | null,
  isCreateMode: boolean,
  selectedDate: string | undefined,
) {
  const [formData, setFormData] = useState<FormData>(DEFAULT_FORM_DATA);

  useEffect(() => {
    if (isCreateMode) {
      setFormData({ ...DEFAULT_FORM_DATA, datum: selectedDate || '' });
    } else if (activity) {
      setFormData(buildFormDataFromActivity(activity));
    }
  }, [activity, isCreateMode, selectedDate]);

  const handleInputChange = (field: string, value: string | boolean) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  return { formData, handleInputChange };
}

interface ActivityFormModelOptions {
  activity: Activity | null;
  isCreateMode: boolean;
  selectedDate: string | undefined;
  stays: StayZoneSource[];
}

// Form values plus the zone to show and save (contract 2.4).
function useActivityFormModel({
  activity,
  isCreateMode,
  selectedDate,
  stays,
}: ActivityFormModelOptions) {
  const { formData, handleInputChange } = useActivityFormState(
    activity,
    isCreateMode,
    selectedDate,
  );
  const { timeZone, stay } = useActivityFormZone({
    date: formData.datum,
    chosenZone: formData.time_zone,
    storedZone: activity?.time_zone,
    isNewItem: isCreateMode,
    stays,
  });
  return { formData, handleInputChange, timeZone, stay };
}

interface UseActivitySaveHandlersOptions {
  formData: FormData;
  timeZone: string;
  activity: Activity | null;
  isCreateMode: boolean;
  onSave: (updated: Activity) => void;
  onDelete: (activityId: string) => void;
  onCreate?: (newActivity: Omit<Activity, 'id'>) => void;
  onClose: () => void;
}

function useActivitySaveHandlers({
  formData,
  timeZone,
  activity,
  isCreateMode,
  onSave,
  onDelete,
  onCreate,
  onClose,
}: UseActivitySaveHandlersOptions) {
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await performSave({ formData, timeZone, activity, isCreateMode, onSave, onCreate });
      onClose();
    } catch {
      // intentionally ignored
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!activity) {
      return;
    }
    setIsDeleting(true);
    try {
      await onDelete(activity.id);
      onClose();
    } catch {
      // intentionally ignored
    } finally {
      setIsDeleting(false);
    }
  };

  return { isLoading, isDeleting, handleSave, handleDelete };
}

interface PerformSaveOptions {
  formData: FormData;
  timeZone: string;
  activity: Activity | null;
  isCreateMode: boolean;
  onSave: (updated: Activity) => void;
  onCreate?: (newActivity: Omit<Activity, 'id'>) => void;
}

async function performSave({
  formData,
  timeZone,
  activity,
  isCreateMode,
  onSave,
  onCreate,
}: PerformSaveOptions) {
  if (isCreateMode && onCreate) {
    await onCreate(buildCreateActivityPayload(formData, activity, timeZone));
  } else if (activity) {
    await onSave(buildUpdatedActivityPayload(formData, activity, timeZone));
  }
}

function formatDateInDutch(dateString: string) {
  return dayjs(dateString).format('dddd DD MMMM YYYY');
}

function resolveDisplayDate(isCreateMode: boolean, selectedDate?: string, activityDate?: string) {
  return isCreateMode ? selectedDate || '' : activityDate || '';
}

function computeIsSaveDisabled(isLoading: boolean, formData: FormData) {
  return isLoading || !formData.titel.trim() || !formData.starttijd || !formData.datum;
}

interface ActivityModalLayoutProps {
  isOpen: boolean;
  isCreateMode: boolean;
  displayDate: string;
  formData: FormData;
  isLoading: boolean;
  isDeleting: boolean;
  doelgroepOptions: DoelgroepOption[];
  timeZone: string;
  stay: StayZone | null;
  onInputChange: FieldChangeHandler;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function ActivityModalLayout({
  isOpen,
  isCreateMode,
  displayDate,
  formData,
  isLoading,
  isDeleting,
  doelgroepOptions,
  timeZone,
  stay,
  onInputChange,
  onSave,
  onDelete,
  onClose,
}: ActivityModalLayoutProps) {
  const isSaveDisabled = computeIsSaveDisabled(isLoading, formData);
  return (
    <StandardModal
      isOpen={isOpen}
      title={isCreateMode ? 'Nieuwe activiteit' : 'Activiteit bewerken'}
      onClose={onClose}
      showCloseButton={false}
      maxWidth="2xl"
      titleAlign="left"
    >
      <p className="-mt-6 mb-6 text-left text-gray-600">{formatDateInDutch(displayDate)}</p>
      <ActivityFormFields
        formData={formData}
        doelgroepOptions={doelgroepOptions}
        timeZone={timeZone}
        stay={stay}
        onInputChange={onInputChange}
      />
      <ActivityFormActions
        isCreateMode={isCreateMode}
        isLoading={isLoading}
        isDeleting={isDeleting}
        isSaveDisabled={isSaveDisabled}
        onSave={onSave}
        onDelete={onDelete}
        onClose={onClose}
      />
    </StandardModal>
  );
}

type FieldChangeHandler = (field: string, value: string | boolean) => void;

interface CategoryAndTitleRowProps {
  activiteitstype: string;
  titel: string;
  onInputChange: FieldChangeHandler;
}

function ActivityCategoryAndTitleRow({
  activiteitstype,
  titel,
  onInputChange,
}: CategoryAndTitleRowProps) {
  return (
    <div className="grid grid-cols-2 items-center gap-6">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Categorie</label>
        <select
          value={activiteitstype}
          onChange={(e) => onInputChange('activiteitstype', e.target.value)}
          className={INPUT_CLASS}
          title="Categorie"
        >
          {ACTIVITY_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Titel</label>
        <input
          type="text"
          value={titel}
          onChange={(e) => onInputChange('titel', e.target.value)}
          className={INPUT_CLASS}
          title="Titel"
        />
      </div>
    </div>
  );
}

interface DateAndTimeRowProps {
  datum: string;
  starttijd: string;
  onInputChange: FieldChangeHandler;
}

function ActivityDateAndTimeRow({ datum, starttijd, onInputChange }: DateAndTimeRowProps) {
  return (
    <div className="grid grid-cols-2 items-center gap-6">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Datum</label>
        <input
          type="date"
          value={datum}
          onChange={(e) => onInputChange('datum', e.target.value)}
          className={INPUT_CLASS}
          title="Datum"
        />
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Starttijd</label>
        <input
          type="time"
          value={starttijd}
          onChange={(e) => onInputChange('starttijd', e.target.value)}
          className={INPUT_CLASS}
          title="Starttijd"
        />
      </div>
    </div>
  );
}

interface DeadlineRowProps {
  deadline: string;
  timeZone: string;
  date: string;
  onInputChange: FieldChangeHandler;
}

function ActivityDeadlineRow({ deadline, timeZone, date, onInputChange }: DeadlineRowProps) {
  return (
    <div
      className="grid grid-cols-1 items-end gap-x-6 gap-y-2 sm:grid-cols-2"
      data-testid="activity-deadline-row"
    >
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Deadline (optioneel)</label>
        <input
          type="time"
          value={deadline}
          onChange={(e) => onInputChange('deadline', e.target.value)}
          className={INPUT_CLASS}
          title="Deadline"
        />
      </div>
      <div className="sm:pb-2.5">
        <ActivityDeadlineZoneNote zone={timeZone} date={date} />
      </div>
    </div>
  );
}

interface SendMethodRowProps {
  verzendNotificatie: boolean;
  toonInSchema: boolean;
  onInputChange: FieldChangeHandler;
}

function ActivitySendMethodRow({
  verzendNotificatie,
  toonInSchema,
  onInputChange,
}: SendMethodRowProps) {
  return (
    <div className="grid grid-cols-2 items-center gap-6">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Verzendmethode</label>
        <div className="space-y-2">
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={verzendNotificatie}
              onChange={(e) => onInputChange('verzendNotificatie', e.target.checked)}
              className={CHECKBOX_CLASS}
              title="Stuur notificatie"
            />
            <span className="ml-2 text-sm text-gray-700">Stuur notificatie</span>
          </label>
          <label className="flex items-center">
            <input
              type="checkbox"
              checked={toonInSchema}
              onChange={(e) => onInputChange('toonInSchema', e.target.checked)}
              className={CHECKBOX_CLASS}
              title="Toon in reisschema"
            />
            <span className="ml-2 text-sm text-gray-700">Toon in reisschema</span>
          </label>
        </div>
      </div>
      <div></div>
    </div>
  );
}

interface ReactieAndDoelgroepRowProps {
  typeReactie: string;
  target_group: string;
  doelgroepOptions: DoelgroepOption[];
  onInputChange: FieldChangeHandler;
}

function ActivityReactieAndDoelgroepRow({
  typeReactie,
  target_group,
  doelgroepOptions,
  onInputChange,
}: ReactieAndDoelgroepRowProps) {
  return (
    <div className="grid grid-cols-2 items-center gap-6">
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Type Reactie</label>
        <select
          value={typeReactie}
          onChange={(e) => onInputChange('typeReactie', e.target.value)}
          className={INPUT_CLASS}
          title="Type Reactie"
        >
          {REACTIE_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-gray-700">Doelgroep</label>
        <select
          value={target_group}
          onChange={(e) => onInputChange('target_group', e.target.value)}
          className={INPUT_CLASS}
          title="Doelgroep"
        >
          {doelgroepOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

interface DescriptionRowProps {
  description: string;
  onInputChange: FieldChangeHandler;
}

function ActivityDescriptionRow({ description, onInputChange }: DescriptionRowProps) {
  return (
    <div>
      <label className="mb-2 block text-sm font-medium text-gray-700">Omschrijving</label>
      <textarea
        value={description}
        onChange={(e) => onInputChange('description', e.target.value)}
        rows={4}
        className={TEXTAREA_CLASS}
        title="Omschrijving"
      />
    </div>
  );
}

interface ActivityFormFieldsProps {
  formData: FormData;
  doelgroepOptions: DoelgroepOption[];
  timeZone: string;
  stay: StayZone | null;
  onInputChange: FieldChangeHandler;
}

function ActivityFormFields({
  formData,
  doelgroepOptions,
  timeZone,
  stay,
  onInputChange,
}: ActivityFormFieldsProps) {
  return (
    <div className="space-y-6">
      <ActivityCategoryAndTitleRow
        activiteitstype={formData.activiteitstype}
        titel={formData.titel}
        onInputChange={onInputChange}
      />
      <ActivityDateAndTimeRow
        datum={formData.datum}
        starttijd={formData.starttijd}
        onInputChange={onInputChange}
      />
      <ActivityTimeZoneRow
        zone={timeZone}
        date={formData.datum}
        stay={stay}
        onChange={(zone) => onInputChange('time_zone', zone)}
      />
      <ActivityDeadlineRow
        deadline={formData.deadline}
        timeZone={timeZone}
        date={formData.datum}
        onInputChange={onInputChange}
      />
      <ActivitySendMethodRow
        verzendNotificatie={formData.verzendNotificatie}
        toonInSchema={formData.toonInSchema}
        onInputChange={onInputChange}
      />
      <ActivityReactieAndDoelgroepRow
        typeReactie={formData.typeReactie}
        target_group={formData.target_group}
        doelgroepOptions={doelgroepOptions}
        onInputChange={onInputChange}
      />
      <ActivityDescriptionRow description={formData.description} onInputChange={onInputChange} />
    </div>
  );
}

interface ActivityFormActionsProps {
  isCreateMode: boolean;
  isLoading: boolean;
  isDeleting: boolean;
  isSaveDisabled: boolean;
  onSave: () => void;
  onDelete: () => void;
  onClose: () => void;
}

function ActivityFormActions({
  isCreateMode,
  isLoading,
  isDeleting,
  isSaveDisabled,
  onSave,
  onDelete,
  onClose,
}: ActivityFormActionsProps) {
  return (
    <div className="mt-12 flex items-center justify-between">
      {!isCreateMode && (
        <button
          type="button"
          onClick={onDelete}
          disabled={isDeleting}
          className="rounded-lg bg-red-500 px-6 py-3 text-white transition-colors hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isDeleting ? 'Verwijderen...' : 'Verwijder'}
        </button>
      )}
      {isCreateMode && <div></div>}
      <div className="flex space-x-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-gray-300 bg-white px-6 py-3 text-gray-700 transition-colors hover:bg-gray-50"
        >
          Annuleer
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaveDisabled}
          className="rounded-lg bg-yellow-500 px-6 py-3 text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? 'Opslaan...' : 'Opslaan'}
        </button>
      </div>
    </div>
  );
}

export default function ActivityEditModal({
  isOpen,
  onClose,
  activity,
  onSave,
  onDelete,
  onCreate,
  isCreateMode = false,
  selectedDate,
  tripId,
  stays = [],
}: ActivityEditModalProps) {
  const { formData, handleInputChange, timeZone, stay } = useActivityFormModel({
    activity,
    isCreateMode,
    selectedDate,
    stays,
  });
  const doelgroepOptions = useDoelgroepOptions(tripId ?? activity?.trip_id);

  const { isLoading, isDeleting, handleSave, handleDelete } = useActivitySaveHandlers({
    formData,
    timeZone,
    activity,
    isCreateMode,
    onSave,
    onDelete,
    onCreate,
    onClose,
  });

  if (!isCreateMode && !activity) {
    return null;
  }

  return (
    <ActivityModalLayout
      isOpen={isOpen}
      isCreateMode={isCreateMode}
      displayDate={resolveDisplayDate(isCreateMode, selectedDate, activity?.date)}
      formData={formData}
      isLoading={isLoading}
      isDeleting={isDeleting}
      doelgroepOptions={doelgroepOptions}
      timeZone={timeZone}
      stay={stay}
      onInputChange={handleInputChange}
      onSave={handleSave}
      onDelete={handleDelete}
      onClose={onClose}
    />
  );
}
