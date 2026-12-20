'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';

import DOMPurify from 'dompurify';

import {
  bookingSettingsErrorMessage,
  extraCategoryLabel,
  extrasHaveValidCategories,
  personTypesHaveValidCategories,
  withCompleteAgeBounds,
} from '@/lib/booking-settings/booking-categories';
import {
  editableTextItems,
  findTextItemsProblem,
  MAX_TEXT_ITEMS,
  readTextItems,
  type TripTextItem,
  withLegacyTextFields,
} from '@/lib/booking-settings/trip-text-items';
import { resolveCurrentLogoUrl } from '@/lib/helpers/branding-logo';
import { isSquareImage, readImageSize } from '@/lib/helpers/image-squareness';
import {
  normalizePersonType,
  parsePersonsConfig,
  validatePersonType,
} from '@/lib/types/person-type';
import { validateDepositPercentage } from '@/lib/validations/booking-settings';
import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import {
  GuideListExplanation,
  GuideListReadValue,
  GuideListToggle,
} from '@/components/dashboard/GuideListToggle';
import ScrollRegion from '@/components/dashboard/ScrollRegion';
import InputField from '@/components/forms/InputField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import AccommodationImageField from '@/components/organizer/booking-settings/AccommodationImageField';
import ExtraCategorySelect from '@/components/organizer/booking-settings/ExtraCategorySelect';
import { OrgSpokenLanguagesSection } from '@/components/organizer/booking-settings/SpokenLanguagesSettingsSections';
import TripTextsField from '@/components/organizer/booking-settings/TripTextsField';
import PersonTypeEditRow from '@/components/organizer/person-type/PersonTypeEditRow';
import PersonTypeReadRow from '@/components/organizer/person-type/PersonTypeReadRow';
import RichTextEditor from '@/components/ui/RichTextEditor';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useOrgBookingSettings,
  useUpdateOrgBookingSettings,
  useUploadOrgBrandingImage,
} from '@/hooks/queries/useSettings';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { RichTextEditorRef } from '@/components/ui/RichTextEditor';
import type { ExtraCategory } from '@/lib/booking-settings/booking-categories';
import type { Translate } from '@/lib/i18n/translate';
import type { PersonTypeConfig, PersonTypeConfigInput } from '@/lib/types/person-type';

// ─── Domain interfaces ────────────────────────────────────────────────────────

interface DefaultRoomConfigItem {
  id?: string;
  name: string;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface ExtraConfigItem {
  id?: string;
  code?: string;
  category?: ExtraCategory | null;
  name: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  price_per_person?: number;
  order?: number;
  image_url?: string | null;
  show_in_guide_pilgrim_list?: boolean;
}

interface FaqItem {
  id?: string;
  order?: number;
  question: string;
  answer: string;
}

interface ModalConfig {
  promotion_label?: string;
  text_items?: TripTextItem[];
  [key: string]: string | TripTextItem[] | undefined;
}

interface PaymentProvidersConfig {
  [key: string]: boolean;
}

interface OrganizationBookingSettings {
  id?: string;
  organization_id?: string;
  branding_logo_url?: string | null;
  branding_icon_url?: string | null;
  branding_header_image_url?: string | null;
  branding_primary_color?: string | null;
  branding_secondary_color?: string | null;
  branding_background_color?: string | null;
  branding_header_background_color?: string | null;
  branding_button_color?: string | null;
  branding_text_color?: string | null;
  welcome_text?: string | null;
  persons_config?: PersonTypeConfigInput[] | null;
  roomtypes_config?: unknown;
  extras_config?: ExtraConfigItem[] | null;
  deposit_enabled_default?: boolean;
  deposit_percentage_default?: number | null;
  payment_providers_default?: PaymentProvidersConfig | null;
  modal_config?: ModalConfig | null;
  longinfo_default?: string | null;
  faq_default?: FaqItem[] | null;
  default_room_config?: DefaultRoomConfigItem[] | null;
  spoken_languages?: string[] | null;
  /** Card #787: image of every accommodation without its own; null = the standard image. */
  default_accommodation_image_url?: string | null;
  created_at?: string;
  updated_at?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

function stripId<T extends { id?: string }>(item: T): Omit<T, 'id'> {
  const { id: _id, ...rest } = item;
  void _id;
  return rest;
}

function stripIdFromArrayField<T extends { id?: string }>(value: unknown): Omit<T, 'id'>[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  return (value as T[]).map(stripId);
}

const ARRAY_KEYS_NEEDING_ID_STRIP: (keyof OrganizationBookingSettings)[] = [
  'default_room_config',
  'extras_config',
  'persons_config',
  'faq_default',
];

// Card #576: an admin sets these on the admin portal. The GET still returns
// them with the rest of the row, so an organizer save drops them explicitly.
const ADMIN_ONLY_SETTING_KEYS = new Set(['checkout_template', 'favicon_url']);

// Card #757: the organisation's texts as rows to edit (legacy fields become "Text field n" rows).
function withEditableTexts(settings: OrganizationBookingSettings): OrganizationBookingSettings {
  if (!settings.modal_config) {
    return { ...settings };
  }
  return {
    ...settings,
    modal_config: { ...settings.modal_config, text_items: readTextItems(settings.modal_config) },
  };
}

// Card #757: the labelled texts are cleaned and the legacy text fields derived from them.
function withSavedModalTexts(
  payload: Partial<OrganizationBookingSettings>,
): Partial<OrganizationBookingSettings> {
  if (!payload.modal_config) {
    return payload;
  }
  return { ...payload, modal_config: withLegacyTextFields(payload.modal_config) as ModalConfig };
}

export function buildPayload(
  editFormData: OrganizationBookingSettings,
): Partial<OrganizationBookingSettings> {
  const payload: Partial<OrganizationBookingSettings> = {};

  for (const rawKey of Object.keys(editFormData)) {
    const key = rawKey as keyof OrganizationBookingSettings;
    const value = editFormData[key];
    if (value === undefined || ADMIN_ONLY_SETTING_KEYS.has(rawKey)) {
      continue;
    }
    if (ARRAY_KEYS_NEEDING_ID_STRIP.includes(key) && Array.isArray(value)) {
      const stripped = stripIdFromArrayField(value);
      (payload as Record<string, unknown>)[key] =
        key === 'persons_config' && stripped ? stripped.map(withCompleteAgeBounds) : stripped;
    } else {
      (payload as Record<string, unknown>)[key] = value;
    }
  }

  return withSavedModalTexts(payload);
}

function resolvePersonOrder(person: PersonTypeConfigInput, fallbackIndex: number): number {
  if (person.sortOrder !== undefined) {
    return person.sortOrder;
  }
  if (person.order !== undefined) {
    return person.order;
  }
  return fallbackIndex;
}

/**
 * Normalizes a raw `persons_config` array into fully-populated rows: legacy
 * items (no `price_rule`/`room_places`/`label_singular`) get the shared
 * defaults from `normalizePersonType`, on top of this page's existing
 * id/description/active/sortOrder handling.
 */
export function normalizePersons(persons: PersonTypeConfigInput[]): PersonTypeConfig[] {
  const parsed = parsePersonsConfig(persons) ?? [];
  return parsed.map((person, index) => {
    const normalized = normalizePersonType(person);
    return {
      ...normalized,
      id: person.id ?? generateId('person'),
      description: person.description ?? '',
      active: person.active !== undefined ? person.active : true,
      sortOrder: resolvePersonOrder(normalized, index),
      order: person.order !== undefined ? person.order : index,
    };
  });
}

export function normalizeExtras(extras: ExtraConfigItem[]): ExtraConfigItem[] {
  return extras.map((extra, index) => ({
    ...extra,
    id: extra.id ?? generateId('extra'),
    category: extra.category ?? null,
    name: extra.name ?? '',
    text_field_1: extra.text_field_1 ?? '',
    text_field_2: extra.text_field_2 ?? '',
    text_field_3: extra.text_field_3 ?? '',
    price_per_person: extra.price_per_person ?? 0,
    order: extra.order !== undefined ? extra.order : index,
    image_url: extra.image_url ?? null,
    show_in_guide_pilgrim_list: extra.show_in_guide_pilgrim_list === true,
  }));
}

function normalizeRooms(rooms: DefaultRoomConfigItem[]): DefaultRoomConfigItem[] {
  return rooms.map((room, index) => ({
    id: room.id ?? generateId(`room_${index}`),
    name: room.name ?? '',
    description_1: room.description_1 ?? '',
    description_2: room.description_2 ?? '',
    description_3: room.description_3 ?? '',
    image_url: room.image_url ?? null,
  }));
}

function normalizeFaqs(faqs: FaqItem[]): FaqItem[] {
  return faqs.map((faq, index) => ({
    id: faq.id ?? generateId('faq'),
    order: faq.order !== undefined ? faq.order : index + 1,
    question: faq.question ?? '',
    answer: faq.answer ?? '',
  }));
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/svg+xml'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

async function validateIconFile(file: File, translate: Translate): Promise<string | null> {
  const fileError = validateImageFile(file, translate);
  if (fileError) {
    return fileError;
  }
  const size = await readImageSize(file);
  return size && isSquareImage(size) ? null : translate('errorIconNotSquare');
}

function validateImageFile(file: File, translate: Translate): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return translate('errorImageType');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return translate('errorImageSize');
  }
  return null;
}

// ─── Icon sub-components ──────────────────────────────────────────────────────

function SpinnerIcon({ className }: { className: string }) {
  return (
    <svg
      className={`${className} animate-spin text-gray-800`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
      />
    </svg>
  );
}

function UploadIcon({ className }: { className: string }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
      />
    </svg>
  );
}

function DeleteIcon() {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
      />
    </svg>
  );
}

function AddIcon() {
  return (
    <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
    </svg>
  );
}

// ─── Upload button sub-components ─────────────────────────────────────────────

interface UploadButtonProps {
  uploading: boolean;
  hasExisting: boolean;
  labelFor: string;
  uploadingLabel: string;
  replaceLabel: string;
  uploadLabel: string;
}

function UploadButton({
  uploading,
  hasExisting,
  labelFor,
  uploadingLabel,
  replaceLabel,
  uploadLabel,
}: UploadButtonProps) {
  const activeClass = 'bg-yellow-400 text-gray-800 hover:bg-yellow-500';
  const disabledClass = 'cursor-not-allowed bg-gray-300 text-gray-500';

  return (
    <label
      htmlFor={labelFor}
      className={`inline-flex cursor-pointer items-center rounded px-4 py-2 text-sm transition-colors ${uploading ? disabledClass : activeClass}`}
    >
      {uploading ? (
        <>
          <SpinnerIcon className="-ms-1 me-2 h-4 w-4" />
          {uploadingLabel}
        </>
      ) : (
        <>
          <UploadIcon className="me-2 h-4 w-4" />
          {hasExisting ? replaceLabel : uploadLabel}
        </>
      )}
    </label>
  );
}

interface SmallUploadButtonProps {
  uploading: boolean;
  hasExisting: boolean;
  labelFor: string;
}

function SmallUploadButton({ uploading, hasExisting, labelFor }: SmallUploadButtonProps) {
  const translate = useTranslations('bookings.settings');
  const activeClass = 'bg-yellow-400 text-gray-800 hover:bg-yellow-500';
  const disabledClass = 'cursor-not-allowed bg-gray-300 text-gray-500';

  return (
    <label
      htmlFor={labelFor}
      className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${uploading ? disabledClass : activeClass}`}
    >
      {uploading ? (
        <>
          <SpinnerIcon className="-ms-1 me-1 h-3 w-3" />
          {translate('uploading')}
        </>
      ) : (
        <>
          <UploadIcon className="me-1 h-3 w-3" />
          {hasExisting ? translate('replace') : translate('upload')}
        </>
      )}
    </label>
  );
}

// ─── Section header sub-component ─────────────────────────────────────────────

interface SectionHeaderProps {
  title: string;
  sectionKey: string;
  editingSection: string | null;
  saving: boolean;
  onEdit: (section: string) => void;
  onCancel: () => void;
  onSave: () => void;
  /** Disables (and blocks) the save action, e.g. while a Personen row is invalid. */
  saveDisabled?: boolean;
}

function SectionHeader({
  title,
  sectionKey,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  saveDisabled = false,
}: SectionHeaderProps) {
  const translate = useTranslations('bookings.settings');
  const isEditing = editingSection === sectionKey;

  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex items-center space-x-3 rtl:space-x-reverse">
        <SectionTitle title={title} />
        {!isEditing && (
          <button
            type="button"
            onClick={() => onEdit(sectionKey)}
            className="transition-opacity hover:opacity-80"
          >
            <Image
              src="/icons/Edit_icon.png"
              alt={translate('edit')}
              width={25}
              height={30}
              className="h-[30px] w-[25px]"
            />
          </button>
        )}
      </div>
      {isEditing && (
        <div className="flex space-x-2 rtl:space-x-reverse">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-700 transition-colors hover:bg-yellow-50"
          >
            {translate('cancel')}
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving || saveDisabled}
            title={saveDisabled ? translate('fixInvalidRows') : undefined}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
          >
            {saving ? translate('saving') : translate('save')}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Toggle display sub-component ─────────────────────────────────────────────

function ToggleDisplay({ active }: { active: boolean }) {
  return (
    <div className={`h-6 w-11 rounded-full ${active ? 'bg-yellow-400' : 'bg-gray-200'}`}>
      <div
        className={`ms-0.5 mt-0.5 h-5 w-5 rounded-full bg-white transition-transform ${active ? 'translate-x-5 rtl:-translate-x-5' : ''}`}
      />
    </div>
  );
}

// ─── Personen table sub-components ────────────────────────────────────────────

interface PersonsEditTableProps {
  persons: PersonTypeConfigInput[];
  onChange: (updated: PersonTypeConfigInput[]) => void;
  onAdd: () => void;
}

/** True when every row passes `validatePersonType` — gates the section save. */
/** True when every extra has a valid category — gates the Extra's section save. */
export function extrasAreValid(extras: ExtraConfigItem[]): boolean {
  return extrasHaveValidCategories(extras);
}

export function personsAreValid(persons: PersonTypeConfigInput[]): boolean {
  return (
    persons.every((person) => validatePersonType(person).length === 0) &&
    personTypesHaveValidCategories(persons)
  );
}

function PersonsEditTable({ persons, onChange, onAdd }: PersonsEditTableProps) {
  const translate = useTranslations('bookings.settings');
  function updatePerson(index: number, patch: Partial<PersonTypeConfigInput>) {
    const updated = [...persons];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  }

  function removePerson(index: number) {
    const updated = [...persons];
    updated.splice(index, 1);
    onChange(updated);
  }

  return (
    <div className="space-y-4">
      <ScrollRegion label={translate('persons.title')}>
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.order')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.name')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.description')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.category')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.minAge')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.maxAge')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.priceRule')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.amount')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.roomOccupancy')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.singular')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.active')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {persons.length > 0 ? (
              persons.map((person, index) => (
                <PersonTypeEditRow
                  key={person.id ?? index}
                  person={person}
                  index={index}
                  showActiveColumn
                  onChange={(patch) => updatePerson(index, patch)}
                  onRemove={() => removePerson(index)}
                />
              ))
            ) : (
              <tr>
                <td colSpan={12} className="px-4 py-4 text-center text-gray-500">
                  {translate('persons.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollRegion>
      <GuideListExplanation />
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
      >
        <AddIcon />
        <span>{translate('addType')}</span>
      </button>
    </div>
  );
}

interface PersonsReadTableProps {
  persons: PersonTypeConfigInput[];
}

function PersonsReadTable({ persons }: PersonsReadTableProps) {
  const translate = useTranslations('bookings.settings');
  const sorted = [...persons]
    .filter((person) => person.active !== false)
    .sort((personA, personB) => {
      const orderA = personA.sortOrder ?? personA.order ?? 0;
      const orderB = personB.sortOrder ?? personB.order ?? 0;
      return orderA - orderB;
    });

  return (
    <ScrollRegion label={translate('persons.title')}>
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.order')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.name')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.description')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.category')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">{translate('col.age')}</th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.priceRule')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.occupancy')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.active')}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.length > 0 ? (
            sorted.map((person, index) => (
              <PersonTypeReadRow
                key={person.id ?? index}
                person={person}
                index={index}
                showActiveColumn
              />
            ))
          ) : (
            <tr>
              <td colSpan={8} className="px-4 py-4 text-center text-gray-500">
                {translate('persons.empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

// ─── Rooms table sub-components ───────────────────────────────────────────────

interface RoomsEditTableProps {
  rooms: DefaultRoomConfigItem[];
  uploadingRoomTypeImages: Record<string, boolean>;
  onChange: (updated: DefaultRoomConfigItem[]) => void;
  onAdd: () => void;
  onImageUpload: (event: React.ChangeEvent<HTMLInputElement>, index: number) => void;
}

function RoomsEditTable({
  rooms,
  uploadingRoomTypeImages,
  onChange,
  onAdd,
  onImageUpload,
}: RoomsEditTableProps) {
  const translate = useTranslations('bookings.settings');
  function updateRoom(index: number, patch: Partial<DefaultRoomConfigItem>) {
    const updated = [...rooms];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  }

  function removeRoom(index: number) {
    const updated = [...rooms];
    updated.splice(index, 1);
    onChange(updated);
  }

  return (
    <div className="space-y-4">
      <ScrollRegion label={translate('rooms.title')}>
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('rooms.colName')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.photo')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('rooms.text1')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('rooms.text2')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('rooms.text3')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rooms.length > 0 ? (
              rooms.map((room, index) => {
                const roomKey = room.id ?? String(index);
                const isUploading = uploadingRoomTypeImages[roomKey] ?? false;

                return (
                  <tr key={roomKey} className="border-b border-gray-100">
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.name ?? ''}
                        onChange={(value: string) => updateRoom(index, { name: value })}
                        placeholder={translate('rooms.namePlaceholder')}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <div className="space-y-2">
                        {room.image_url ? (
                          <Image
                            src={room.image_url}
                            alt={translate('photoFor', {
                              name: room.name || translate('roomTypeFallback'),
                            })}
                            width={100}
                            height={100}
                            className="mb-2 max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                          />
                        ) : null}
                        <div className="relative">
                          <input
                            type="file"
                            accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
                            onChange={(evt) => onImageUpload(evt, index)}
                            disabled={isUploading}
                            aria-label={translate('uploadPhotoFor', {
                              name: room.name || translate('roomTypeFallback'),
                            })}
                            className="hidden"
                            id={`room-type-image-upload-${roomKey}`}
                          />
                          <SmallUploadButton
                            uploading={isUploading}
                            hasExisting={!!room.image_url}
                            labelFor={`room-type-image-upload-${roomKey}`}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.description_1 ?? ''}
                        onChange={(value: string) => updateRoom(index, { description_1: value })}
                        placeholder={translate('rooms.descriptionPlaceholder1')}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.description_2 ?? ''}
                        onChange={(value: string) => updateRoom(index, { description_2: value })}
                        placeholder={translate('rooms.descriptionPlaceholder2')}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.description_3 ?? ''}
                        onChange={(value: string) => updateRoom(index, { description_3: value })}
                        placeholder={translate('rooms.descriptionPlaceholder3')}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => removeRoom(index)}
                        className="text-red-500 transition-colors hover:text-red-700"
                        title={translate('delete')}
                      >
                        <DeleteIcon />
                      </button>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-4 text-center text-gray-500">
                  {translate('rooms.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollRegion>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
      >
        <AddIcon />
        <span>{translate('addRoomText')}</span>
      </button>
    </div>
  );
}

interface RoomsReadTableProps {
  rooms: DefaultRoomConfigItem[];
}

function RoomsReadTable({ rooms }: RoomsReadTableProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <ScrollRegion label={translate('rooms.title')}>
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('rooms.colName')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.photo')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('rooms.text1')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('rooms.text2')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('rooms.text3')}
            </th>
          </tr>
        </thead>
        <tbody>
          {rooms.length > 0 ? (
            rooms.map((room, index) => (
              <tr key={room.id ?? index} className="border-b border-gray-100">
                <td className="px-4 py-2 font-medium text-gray-600">{room.name || '-'}</td>
                <td className="px-4 py-2">
                  {room.image_url ? (
                    <Image
                      src={room.image_url}
                      alt={translate('photoFor', {
                        name: room.name || translate('roomTypeFallback'),
                      })}
                      width={100}
                      height={100}
                      className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                    />
                  ) : (
                    <span className="text-sm text-gray-400">{translate('noPhoto')}</span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-600">{room.description_1 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{room.description_2 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{room.description_3 || '-'}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={5} className="px-4 py-4 text-center text-gray-500">
                {translate('rooms.empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

// ─── Extras table sub-components ──────────────────────────────────────────────

interface ExtraEditRowProps {
  extra: ExtraConfigItem;
  index: number;
  extraKey: string;
  isUploading: boolean;
  onUpdate: (index: number, patch: Partial<ExtraConfigItem>) => void;
  onRemove: (index: number) => void;
  onImageUpload: (event: React.ChangeEvent<HTMLInputElement>, index: number) => void;
}

function ExtraEditRow({
  extra,
  index,
  extraKey,
  isUploading,
  onUpdate,
  onRemove,
  onImageUpload,
}: ExtraEditRowProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <tr className="border-b border-gray-100">
      <td className="px-4 py-2">
        <InputField
          type="number"
          value={extra.order !== undefined ? extra.order : index + 1}
          onChange={(value: string) => onUpdate(index, { order: parseInt(value) || index + 1 })}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.name ?? ''}
          onChange={(value: string) => onUpdate(index, { name: value })}
        />
      </td>
      <td className="px-4 py-2">
        <ExtraCategorySelect
          value={extra.category}
          onChange={(category) => onUpdate(index, { category })}
        />
      </td>
      <td className="px-4 py-2">
        <div className="space-y-2">
          {extra.image_url ? (
            <Image
              src={extra.image_url}
              alt={translate('photoFor', { name: extra.name || translate('extraFallback') })}
              width={100}
              height={100}
              className="mb-2 max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
            />
          ) : null}
          <div className="relative">
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
              onChange={(evt) => onImageUpload(evt, index)}
              disabled={isUploading}
              aria-label={translate('uploadPhotoFor', {
                name: extra.name || translate('extraFallback'),
              })}
              className="hidden"
              id={`extra-image-upload-${extraKey}`}
            />
            <SmallUploadButton
              uploading={isUploading}
              hasExisting={!!extra.image_url}
              labelFor={`extra-image-upload-${extraKey}`}
            />
          </div>
        </div>
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_1 ?? ''}
          onChange={(value: string) => onUpdate(index, { text_field_1: value })}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_2 ?? ''}
          onChange={(value: string) => onUpdate(index, { text_field_2: value })}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="text"
          value={extra.text_field_3 ?? ''}
          onChange={(value: string) => onUpdate(index, { text_field_3: value })}
        />
      </td>
      <td className="px-4 py-2">
        <InputField
          type="number"
          value={extra.price_per_person ?? ''}
          onChange={(value: string) =>
            onUpdate(index, { price_per_person: parseFloat(value) || 0 })
          }
        />
      </td>
      <td className="px-4 py-2">
        <GuideListToggle
          extraName={extra.name}
          checked={extra.show_in_guide_pilgrim_list === true}
          onChange={(checked) => onUpdate(index, { show_in_guide_pilgrim_list: checked })}
        />
      </td>
      <td className="px-4 py-2">
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="text-red-500 transition-colors hover:text-red-700"
          title={translate('delete')}
        >
          <DeleteIcon />
        </button>
      </td>
    </tr>
  );
}

interface ExtrasEditTableProps {
  extras: ExtraConfigItem[];
  uploadingExtraImages: Record<string, boolean>;
  onChange: (updated: ExtraConfigItem[]) => void;
  onAdd: () => void;
  onImageUpload: (event: React.ChangeEvent<HTMLInputElement>, index: number) => void;
}

function ExtrasEditTable({
  extras,
  uploadingExtraImages,
  onChange,
  onAdd,
  onImageUpload,
}: ExtrasEditTableProps) {
  const guideListTranslate = useTranslations('trips.guideListToggle');
  const translate = useTranslations('bookings.settings');
  function updateExtra(index: number, patch: Partial<ExtraConfigItem>) {
    const updated = [...extras];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  }

  function removeExtra(index: number) {
    const updated = [...extras];
    updated.splice(index, 1);
    onChange(updated);
  }

  return (
    <div className="space-y-4">
      <ScrollRegion label={translate('extras.title')}>
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.order')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.name')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.category')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.photo')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('extras.field1')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('extras.field2')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('extras.field3')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('extras.pricePerPerson')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {guideListTranslate('label')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {extras.length > 0 ? (
              extras.map((extra, index) => {
                const extraKey = extra.id ?? String(index);
                return (
                  <ExtraEditRow
                    key={extraKey}
                    extra={extra}
                    index={index}
                    extraKey={extraKey}
                    isUploading={uploadingExtraImages[extraKey] ?? false}
                    onUpdate={updateExtra}
                    onRemove={removeExtra}
                    onImageUpload={onImageUpload}
                  />
                );
              })
            ) : (
              <tr>
                <td colSpan={10} className="px-4 py-4 text-center text-gray-500">
                  {translate('extras.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollRegion>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
      >
        <AddIcon />
        <span>{translate('addExtra')}</span>
      </button>
    </div>
  );
}

interface ExtrasReadTableProps {
  extras: ExtraConfigItem[];
}

function ExtrasReadTable({ extras }: ExtrasReadTableProps) {
  const guideListTranslate = useTranslations('trips.guideListToggle');
  const categoryTranslate = useTranslations('trips.categories');
  const translate = useTranslations('bookings.settings');
  return (
    <ScrollRegion label={translate('extras.title')}>
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.order')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.name')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.category')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.photo')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('extras.field1')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('extras.field2')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('extras.field3')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('extras.pricePerPerson')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {guideListTranslate('label')}
            </th>
          </tr>
        </thead>
        <tbody>
          {extras.length > 0 ? (
            extras.map((extra, index) => (
              <tr key={extra.id ?? index} className="border-b border-gray-100">
                <td className="px-4 py-2 text-gray-600">{extra.order ?? index + 1}</td>
                <td className="px-4 py-2 text-gray-600">{extra.name || '-'}</td>
                <td className="px-4 py-2 text-gray-600">
                  {extraCategoryLabel(extra.category, categoryTranslate)}
                </td>
                <td className="px-4 py-2">
                  {extra.image_url ? (
                    <Image
                      src={extra.image_url}
                      alt={translate('photoFor', {
                        name: extra.name || translate('extraFallback'),
                      })}
                      width={100}
                      height={100}
                      className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                    />
                  ) : (
                    <span className="text-sm text-gray-400">{translate('noPhoto')}</span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_1 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_2 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_3 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">&euro;{extra.price_per_person ?? '0'}</td>
                <td className="px-4 py-2">
                  <GuideListReadValue value={extra.show_in_guide_pilgrim_list} />
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={9} className="px-4 py-4 text-center text-gray-500">
                {translate('extras.empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

// ─── FAQ table sub-components ──────────────────────────────────────────────────

interface FaqEditTableProps {
  faqs: FaqItem[];
  onChange: (updated: FaqItem[]) => void;
  onAdd: () => void;
}

function FaqEditTable({ faqs, onChange, onAdd }: FaqEditTableProps) {
  const translate = useTranslations('bookings.settings');
  function updateFaq(index: number, patch: Partial<FaqItem>) {
    const updated = [...faqs];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  }

  function removeFaq(index: number) {
    const updated = [...faqs];
    updated.splice(index, 1);
    onChange(updated);
  }

  return (
    <div className="space-y-4">
      <ScrollRegion label={translate('faq.title')}>
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.order')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('faq.question')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('faq.answer')}
              </th>
              <th className="px-4 py-2 text-start font-bold text-gray-800">
                {translate('col.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {faqs.length > 0 ? (
              faqs.map((faq, index) => (
                <tr key={faq.id ?? index} className="border-b border-gray-100">
                  <td className="px-4 py-2">
                    <InputField
                      type="number"
                      value={faq.order !== undefined ? faq.order : index + 1}
                      onChange={(value: string) =>
                        updateFaq(index, { order: parseInt(value) || index + 1 })
                      }
                    />
                  </td>
                  <td className="px-4 py-2">
                    <InputField
                      type="text"
                      value={faq.question ?? ''}
                      onChange={(value: string) => updateFaq(index, { question: value })}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <InputField
                      type="text"
                      value={faq.answer ?? ''}
                      onChange={(value: string) => updateFaq(index, { answer: value })}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => removeFaq(index)}
                      className="text-red-500 transition-colors hover:text-red-700"
                      title={translate('delete')}
                    >
                      <DeleteIcon />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                  {translate('faq.empty')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </ScrollRegion>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 rtl:space-x-reverse"
      >
        <AddIcon />
        <span>{translate('addQuestion')}</span>
      </button>
    </div>
  );
}

interface FaqReadTableProps {
  faqs: FaqItem[];
}

function FaqReadTable({ faqs }: FaqReadTableProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <ScrollRegion label={translate('faq.title')}>
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('col.order')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('faq.question')}
            </th>
            <th className="px-4 py-2 text-start font-bold text-gray-800">
              {translate('faq.answer')}
            </th>
          </tr>
        </thead>
        <tbody>
          {faqs.length > 0 ? (
            faqs.map((faq, index) => (
              <tr key={faq.id ?? index} className="border-b border-gray-100">
                <td className="px-4 py-2 text-gray-600">{faq.order ?? index + 1}</td>
                <td className="px-4 py-2 text-gray-600">{faq.question || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{faq.answer || '-'}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={3} className="px-4 py-4 text-center text-gray-500">
                {translate('faq.empty')}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </ScrollRegion>
  );
}

// ─── Loading skeleton ──────────────────────────────────────────────────────────

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-instellingen" />
      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200" />
            <div className="space-y-6">
              {[1, 2, 3, 4, 5].map((index) => (
                <div key={index} className="rounded-lg bg-white p-6 shadow">
                  <div className="mb-4 h-6 w-1/3 rounded bg-gray-200" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

// ─── Page section components ───────────────────────────────────────────────────

interface SectionProps {
  settings: OrganizationBookingSettings | null;
  editFormData: OrganizationBookingSettings;
  editingSection: string | null;
  saving: boolean;
  onEdit: (section: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onInputChange: (field: keyof OrganizationBookingSettings, value: unknown) => void;
}

function WelcomeSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
}: SectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('welcome.title')}
        sectionKey="welcome"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      {editingSection === 'welcome' ? (
        <textarea
          value={editFormData.welcome_text ?? ''}
          onChange={(evt) => onInputChange('welcome_text', evt.target.value)}
          dir="auto"
          className="min-h-[100px] w-full rounded-lg border border-yellow-400 p-3 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
          placeholder={translate('welcome.placeholder')}
        />
      ) : (
        <div
          dir="auto"
          className="border-b border-dashed border-yellow-400 pb-1 whitespace-pre-line text-gray-600"
        >
          {settings?.welcome_text || '-'}
        </div>
      )}
    </div>
  );
}

interface BrandingSectionProps extends SectionProps {
  uploadingLogo: boolean;
  uploadingHeaderImage: boolean;
  currentLogoUrl: string | null | undefined;
  onLogoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onLogoRemove: () => void;
  uploadingIcon: boolean;
  currentIconUrl: string | null | undefined;
  onIconUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onIconRemove: () => void;
}

function BrandingSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  uploadingLogo,
  currentLogoUrl,
  onLogoUpload,
  onLogoRemove,
  uploadingIcon,
  currentIconUrl,
  onIconUpload,
  onIconRemove,
}: BrandingSectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('branding.title')}
        sectionKey="branding"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <BrandingLogoField
          editingSection={editingSection}
          settings={settings}
          currentLogoUrl={currentLogoUrl}
          uploadingLogo={uploadingLogo}
          onLogoUpload={onLogoUpload}
          onLogoRemove={onLogoRemove}
        />
        <BrandingIconField
          editingSection={editingSection}
          settings={settings}
          currentIconUrl={currentIconUrl}
          uploadingIcon={uploadingIcon}
          onIconUpload={onIconUpload}
          onIconRemove={onIconRemove}
        />
        <BrandingColorField
          label={translate('branding.headerFooter')}
          field="branding_header_background_color"
          placeholder="#f2eadf"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label={translate('branding.pageBackground')}
          field="branding_background_color"
          placeholder="#f0f7f3"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label={translate('branding.modalBackground')}
          field="branding_secondary_color"
          placeholder="#f5efe7"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label={translate('branding.buttonColor')}
          field="branding_button_color"
          placeholder="#b38944"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label={translate('branding.textColor')}
          field="branding_text_color"
          placeholder="#000000"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
      </div>
    </div>
  );
}

type BrandingColorKey = Extract<
  keyof OrganizationBookingSettings,
  | 'branding_header_background_color'
  | 'branding_background_color'
  | 'branding_secondary_color'
  | 'branding_button_color'
  | 'branding_text_color'
>;

interface BrandingColorFieldProps {
  label: string;
  field: BrandingColorKey;
  placeholder: string;
  editingSection: string | null;
  editFormData: OrganizationBookingSettings;
  settings: OrganizationBookingSettings | null;
  onInputChange: (field: keyof OrganizationBookingSettings, value: unknown) => void;
}

function BrandingColorField({
  label,
  field,
  placeholder,
  editingSection,
  editFormData,
  settings,
  onInputChange,
}: BrandingColorFieldProps) {
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{label}</p>
      {editingSection === 'branding' ? (
        <InputField
          type="text"
          value={(editFormData[field] as string | undefined) ?? ''}
          onChange={(value: string) => onInputChange(field, value)}
          placeholder={placeholder}
        />
      ) : (
        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
          {(settings?.[field] as string | undefined) || '-'}
        </p>
      )}
    </div>
  );
}

interface BrandingLogoFieldProps {
  editingSection: string | null;
  settings: OrganizationBookingSettings | null;
  currentLogoUrl: string | null | undefined;
  uploadingLogo: boolean;
  onLogoUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onLogoRemove: () => void;
}

function BrandingLogoField({
  editingSection,
  settings,
  currentLogoUrl,
  uploadingLogo,
  onLogoUpload,
  onLogoRemove,
}: BrandingLogoFieldProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{translate('branding.logo')}</p>
      {editingSection === 'branding' ? (
        <div className="space-y-3">
          {currentLogoUrl ? (
            <Image
              src={currentLogoUrl}
              alt={translate('branding.currentLogo')}
              width={200}
              height={100}
              className="mb-3 max-h-[100px] max-w-[200px] rounded border border-gray-200 bg-white object-contain p-2"
            />
          ) : null}
          <div className="relative">
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
              onChange={onLogoUpload}
              disabled={uploadingLogo}
              aria-label={translate('branding.uploadLogo')}
              className="hidden"
              id="logo-upload-input"
            />
            <UploadButton
              uploading={uploadingLogo}
              hasExisting={!!currentLogoUrl}
              labelFor="logo-upload-input"
              uploadingLabel={translate('uploading')}
              replaceLabel={translate('branding.replaceLogo')}
              uploadLabel={translate('branding.uploadLogoLabel')}
            />
          </div>
          {currentLogoUrl ? (
            <button
              type="button"
              onClick={onLogoRemove}
              className="ms-2 rounded border border-red-300 bg-white px-4 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
            >
              {translate('branding.removeLogo')}
            </button>
          ) : null}
          {currentLogoUrl ? (
            <p className="text-xs text-gray-500">
              Klik op &quot;Logo vervangen&quot; om een nieuw logo te uploaden
            </p>
          ) : null}
        </div>
      ) : (
        <div>
          {settings?.branding_logo_url ? (
            <Image
              src={settings.branding_logo_url}
              alt={translate('branding.logo')}
              width={200}
              height={100}
              className="mb-2 max-h-[100px] max-w-[200px] rounded border border-gray-200 bg-white object-contain p-2"
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              {translate('branding.noLogo')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface BrandingIconFieldProps {
  editingSection: string | null;
  settings: OrganizationBookingSettings | null;
  currentIconUrl: string | null | undefined;
  uploadingIcon: boolean;
  onIconUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onIconRemove: () => void;
}

function BrandingIconPreview({ url, alt }: { url: string; alt: string }) {
  return (
    <Image
      src={url}
      alt={alt}
      width={96}
      height={96}
      className="mb-2 h-24 w-24 rounded border border-gray-200 bg-white object-cover"
    />
  );
}

function BrandingIconReadOnly({ iconUrl }: { iconUrl: string | null | undefined }) {
  const translate = useTranslations('bookings.settings');
  if (iconUrl) {
    return <BrandingIconPreview url={iconUrl} alt={translate('branding.icon')} />;
  }
  return (
    <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
      {translate('branding.noIcon')}
    </p>
  );
}

function BrandingIconField({
  editingSection,
  settings,
  currentIconUrl,
  uploadingIcon,
  onIconUpload,
  onIconRemove,
}: BrandingIconFieldProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{translate('branding.icon')}</p>
      {editingSection === 'branding' ? (
        <div className="space-y-3">
          {currentIconUrl ? (
            <BrandingIconPreview url={currentIconUrl} alt={translate('branding.currentIcon')} />
          ) : null}
          <div className="relative">
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={onIconUpload}
              disabled={uploadingIcon}
              aria-label={translate('branding.uploadIcon')}
              className="hidden"
              id="icon-upload-input"
            />
            <UploadButton
              uploading={uploadingIcon}
              hasExisting={!!currentIconUrl}
              labelFor="icon-upload-input"
              uploadingLabel={translate('uploading')}
              replaceLabel={translate('branding.replaceIcon')}
              uploadLabel={translate('branding.uploadIconLabel')}
            />
          </div>
          {currentIconUrl ? (
            <button
              type="button"
              onClick={onIconRemove}
              className="rounded border border-red-300 bg-white px-4 py-2 text-sm text-red-600 transition-colors hover:bg-red-50"
            >
              {translate('branding.removeIcon')}
            </button>
          ) : null}
          <p className="text-xs text-gray-500">{translate('branding.iconHint')}</p>
        </div>
      ) : (
        <BrandingIconReadOnly iconUrl={settings?.branding_icon_url} />
      )}
    </div>
  );
}

interface ModalSectionProps extends SectionProps {
  uploadingHeaderImage: boolean;
  currentHeaderImageUrl: string | null | undefined;
  onHeaderImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

function ModalSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  uploadingHeaderImage,
  currentHeaderImageUrl,
  onHeaderImageUpload,
}: ModalSectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('modal.title')}
        sectionKey="modal"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="space-y-4">
        <ModalHeaderImageField
          editingSection={editingSection}
          settings={settings}
          currentHeaderImageUrl={currentHeaderImageUrl}
          uploadingHeaderImage={uploadingHeaderImage}
          onHeaderImageUpload={onHeaderImageUpload}
        />
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('modal.promoLabel')}</p>
          {editingSection === 'modal' ? (
            <InputField
              type="text"
              value={editFormData.modal_config?.promotion_label ?? ''}
              onChange={(value: string) =>
                onInputChange('modal_config', {
                  ...(editFormData.modal_config ?? {}),
                  promotion_label: value,
                })
              }
              placeholder={translate('modal.promoPlaceholder')}
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              {settings?.modal_config?.promotion_label || '-'}
            </p>
          )}
        </div>
        <TripTextsField
          isEditing={editingSection === 'modal'}
          editConfig={editFormData.modal_config}
          savedConfig={settings?.modal_config}
          onItemsChange={(items) =>
            onInputChange('modal_config', {
              ...(editFormData.modal_config ?? {}),
              text_items: items,
            })
          }
        />
      </div>
    </div>
  );
}

interface ModalHeaderImageFieldProps {
  editingSection: string | null;
  settings: OrganizationBookingSettings | null;
  currentHeaderImageUrl: string | null | undefined;
  uploadingHeaderImage: boolean;
  onHeaderImageUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

function ModalHeaderImageField({
  editingSection,
  settings,
  currentHeaderImageUrl,
  uploadingHeaderImage,
  onHeaderImageUpload,
}: ModalHeaderImageFieldProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{translate('modal.coverPhoto')}</p>
      {editingSection === 'modal' ? (
        <div className="space-y-3">
          {currentHeaderImageUrl ? (
            <Image
              src={currentHeaderImageUrl}
              alt={translate('modal.currentCoverPhoto')}
              width={300}
              height={150}
              className="mb-3 max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
            />
          ) : null}
          <div className="relative">
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp,image/svg+xml"
              onChange={onHeaderImageUpload}
              disabled={uploadingHeaderImage}
              aria-label={translate('modal.uploadCoverPhotoLabel')}
              className="hidden"
              id="header-image-upload-input"
            />
            <UploadButton
              uploading={uploadingHeaderImage}
              hasExisting={!!currentHeaderImageUrl}
              labelFor="header-image-upload-input"
              uploadingLabel={translate('uploading')}
              replaceLabel={translate('modal.replaceCoverPhoto')}
              uploadLabel={translate('modal.uploadCoverPhotoLabel')}
            />
          </div>
          {currentHeaderImageUrl ? (
            <p className="text-xs text-gray-500">
              Klik op &quot;Omslagfoto vervangen&quot; om een nieuwe omslagfoto te uploaden
            </p>
          ) : null}
        </div>
      ) : (
        <div>
          {settings?.branding_header_image_url ? (
            <Image
              src={settings.branding_header_image_url}
              alt={translate('modal.coverPhoto')}
              width={300}
              height={150}
              className="mb-2 max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              {translate('modal.noCoverPhoto')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface AccommodationImageSectionProps extends SectionProps {
  organizationId: string | null;
  onError: (message: string | null) => void;
}

// Card #787: the image every accommodation without its own image shows, in the
// platform and in the app. Saved with the section; none = the standard image.
function AccommodationImageSection(props: AccommodationImageSectionProps) {
  const { settings, editFormData, editingSection, onInputChange } = props;
  const translate = useTranslations('trips.detail.accommodationImage');
  const isEditing = editingSection === 'accommodatie-afbeelding';
  const currentUrl =
    isEditing && 'default_accommodation_image_url' in editFormData
      ? editFormData.default_accommodation_image_url
      : settings?.default_accommodation_image_url;
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('settingsTitle')}
        sectionKey="accommodatie-afbeelding"
        editingSection={editingSection}
        saving={props.saving}
        onEdit={props.onEdit}
        onCancel={props.onCancel}
        onSave={props.onSave}
      />
      <p className="mb-3 text-sm text-gray-600">{translate('settingsDescription')}</p>
      <AccommodationImageField
        ownUrl={currentUrl}
        defaultUrl={null}
        isEditing={isEditing}
        owner={props.organizationId ? { organizationId: props.organizationId } : null}
        inputId="default-accommodation-image-input"
        onChange={(url) => onInputChange('default_accommodation_image_url', url)}
        onError={props.onError}
      />
    </div>
  );
}

function AanbetalingSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
}: SectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('deposit.title')}
        sectionKey="aanbetaling"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="space-y-4">
        <div className="flex items-center space-x-4 rtl:space-x-reverse">
          <p className="font-bold text-gray-800">{translate('col.active')}</p>
          {editingSection === 'aanbetaling' ? (
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={editFormData.deposit_enabled_default ?? false}
                onChange={(evt) => onInputChange('deposit_enabled_default', evt.target.checked)}
                className="peer sr-only"
              />
              <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:start-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:peer-checked:after:-translate-x-full" />
            </label>
          ) : (
            <ToggleDisplay active={settings?.deposit_enabled_default ?? false} />
          )}
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('deposit.percentage')}</p>
          {editingSection === 'aanbetaling' ? (
            <InputField
              type="number"
              value={editFormData.deposit_percentage_default ?? ''}
              onChange={(value: string) =>
                onInputChange('deposit_percentage_default', value ? parseInt(value) : null)
              }
              placeholder="25"
              min={0}
              max={100}
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              {settings?.deposit_percentage_default || '-'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

const PAYMENT_METHODS = [
  'IDEAL',
  'Bancontact',
  'Credit-/Debetkaarten (EER)',
  'Contante betaling',
] as const;

/** The stored key derives from the Dutch name; only the label shown translates. */
const PAYMENT_METHOD_LABEL_KEYS: Record<string, string> = {
  'Credit-/Debetkaarten (EER)': 'payment.cards',
  'Contante betaling': 'payment.cash',
};

function BetaalmethodenSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
}: SectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('payment.title')}
        sectionKey="betaalmethoden"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="space-y-3">
        {PAYMENT_METHODS.map((method) => {
          const methodKey = method.toLowerCase().replace(/[^a-z0-9]/g, '_');
          const isEnabled = settings?.payment_providers_default?.[methodKey] ?? false;
          const editEnabled = editFormData.payment_providers_default?.[methodKey] ?? false;

          return (
            <div key={method} className="flex items-center justify-between">
              <p className="font-bold text-gray-800">
                {PAYMENT_METHOD_LABEL_KEYS[method]
                  ? translate(PAYMENT_METHOD_LABEL_KEYS[method])
                  : method}
              </p>
              {editingSection === 'betaalmethoden' ? (
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={editEnabled}
                    onChange={(evt) => {
                      const updated = {
                        ...(editFormData.payment_providers_default ?? {}),
                        [methodKey]: evt.target.checked,
                      };
                      onInputChange('payment_providers_default', updated);
                    }}
                    className="peer sr-only"
                  />
                  <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:start-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white rtl:peer-checked:after:-translate-x-full" />
                </label>
              ) : (
                <ToggleDisplay active={isEnabled} />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ReisinformatieSectionProps extends SectionProps {
  reisinformatieEditorRef: React.RefObject<RichTextEditorRef | null>;
  onInsertTemplateVariable: (variable: string) => void;
}

function ReisinformatieSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  reisinformatieEditorRef,
  onInsertTemplateVariable,
}: ReisinformatieSectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('tripInfo.title')}
        sectionKey="reisinformatie"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      {editingSection === 'reisinformatie' ? (
        <RichTextEditor
          ref={reisinformatieEditorRef}
          content={editFormData.longinfo_default ?? ''}
          onChange={(html) => onInputChange('longinfo_default', html)}
        >
          <div className="mb-2">
            <label className="mb-2 block text-sm font-medium text-gray-700">
              {translate('tripInfo.insertVariables')}
            </label>
            <TemplateVariableToolbar onInsert={onInsertTemplateVariable} />
            <p className="mt-2 text-xs text-gray-500">{translate('tripInfo.insertHint')}</p>
          </div>
        </RichTextEditor>
      ) : (
        <div
          className="border-b border-dashed border-yellow-400 pb-1 text-gray-600"
          dangerouslySetInnerHTML={{
            __html: DOMPurify.sanitize(settings?.longinfo_default || '-'),
          }}
        />
      )}
    </div>
  );
}

// ─── Main page component ───────────────────────────────────────────────────────

function useInstellingenSettings() {
  const { data: user, isPending: userPending } = useCurrentUser();
  const organizationId = user?.organization_id ?? null;
  const settingsQuery = useOrgBookingSettings(organizationId ?? '');
  const updateSettingsMutation = useUpdateOrgBookingSettings(organizationId ?? '');
  const uploadBrandingMutation = useUploadOrgBrandingImage(organizationId ?? '');

  useDashboardGuard();

  return {
    user,
    organizationId,
    settings: (settingsQuery.data ?? null) as OrganizationBookingSettings | null,
    settingsError: settingsQuery.error,
    loading: userPending || (!!organizationId && settingsQuery.isPending),
    updateSettingsMutation,
    uploadBrandingMutation,
  };
}

export default function BoekingenInstellingenPage() {
  const translate = useTranslations('bookings.settings');
  const backendErrorTranslate = useTranslations('trips.categories.backend');
  const textItemsTranslate = useTranslations('trips.detail.bookingSettings.textItems');
  const {
    user,
    organizationId,
    settings,
    settingsError,
    loading,
    updateSettingsMutation,
    uploadBrandingMutation,
  } = useInstellingenSettings();
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<OrganizationBookingSettings>({});
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingIcon, setUploadingIcon] = useState(false);
  const [uploadingHeaderImage, setUploadingHeaderImage] = useState(false);
  const [uploadingRoomTypeImages, setUploadingRoomTypeImages] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingExtraImages, setUploadingExtraImages] = useState<Record<string, boolean>>({});
  const reisinformatieEditorRef = useRef<RichTextEditorRef>(null);

  useEffect(() => {
    if (settingsError) {
      setPageError(settingsError instanceof Error ? settingsError.message : translate('errorLoad'));
    }
  }, [settingsError, translate]);

  const handleSaveSettings = async () => {
    if (!organizationId) {
      return;
    }
    setSuccess(null);
    const depositError = validateDepositPercentage(editFormData.deposit_percentage_default);
    if (depositError) {
      setPageError(depositError);
      return;
    }
    const textsProblem = findTextItemsProblem(editableTextItems(editFormData.modal_config));
    if (textsProblem) {
      setPageError(textItemsTranslate(`errors.${textsProblem}`, { max: MAX_TEXT_ITEMS }));
      return;
    }
    try {
      setSaving(true);
      setPageError(null);
      const payload = buildPayload(editFormData);
      await updateSettingsMutation.mutateAsync(payload);
      setEditingSection(null);
      setEditFormData({});
      setSuccess(translate('savedSuccess'));
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      setPageError(
        (err instanceof Error
          ? bookingSettingsErrorMessage(err.message, backendErrorTranslate)
          : null) ?? (err instanceof Error ? err.message : translate('errorSave')),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    if (!settings) {
      return;
    }
    if (section === 'personen' && Array.isArray(settings.persons_config)) {
      setEditFormData({ ...settings, persons_config: normalizePersons(settings.persons_config) });
    } else if (section === 'extras' && Array.isArray(settings.extras_config)) {
      setEditFormData({ ...settings, extras_config: normalizeExtras(settings.extras_config) });
    } else if (
      section === 'standaard-kamerteksten' &&
      Array.isArray(settings.default_room_config)
    ) {
      setEditFormData({
        ...settings,
        default_room_config: normalizeRooms(settings.default_room_config),
      });
    } else if (section === 'faq' && Array.isArray(settings.faq_default)) {
      setEditFormData({ ...settings, faq_default: normalizeFaqs(settings.faq_default) });
    } else {
      setEditFormData(withEditableTexts(settings));
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditFormData({});
  };

  const handleInputChange = (field: keyof OrganizationBookingSettings, value: unknown) => {
    setEditFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleInsertTemplateVariable = (variable: string) => {
    if (reisinformatieEditorRef.current) {
      reisinformatieEditorRef.current.insertContent(variable);
    } else {
      const currentValue = editFormData.longinfo_default ?? '';
      handleInputChange('longinfo_default', currentValue + variable);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.organization_id) {
      return;
    }
    const validationError = validateImageFile(file, translate);
    if (validationError) {
      setPageError(validationError);
      return;
    }
    try {
      setUploadingLogo(true);
      setPageError(null);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', user.organization_id as string);
      const logoUrl = await uploadBrandingMutation.mutateAsync({
        apiPath: '/api/upload/organization-logo',
        formData,
      });
      setEditFormData((prev) => ({ ...prev, branding_logo_url: logoUrl }));
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translate('errorUploadLogo'));
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleLogoRemove = () => {
    setEditFormData((prev) => ({ ...prev, branding_logo_url: null }));
  };

  const handleIconUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    if (!file || !user?.organization_id) {
      return;
    }
    const validationError = await validateIconFile(file, translate);
    if (validationError) {
      setPageError(validationError);
      input.value = '';
      return;
    }
    try {
      setUploadingIcon(true);
      setPageError(null);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', user.organization_id as string);
      const iconUrl = await uploadBrandingMutation.mutateAsync({
        apiPath: '/api/upload/organization-icon',
        formData,
      });
      setEditFormData((prev) => ({ ...prev, branding_icon_url: iconUrl }));
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translate('errorUploadIcon'));
    } finally {
      setUploadingIcon(false);
      input.value = '';
    }
  };

  const handleIconRemove = () => {
    setEditFormData((prev) => ({ ...prev, branding_icon_url: null }));
  };

  const handleHeaderImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.organization_id) {
      return;
    }
    const validationError = validateImageFile(file, translate);
    if (validationError) {
      setPageError(validationError);
      return;
    }
    try {
      setUploadingHeaderImage(true);
      setPageError(null);
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', user.organization_id as string);
      const headerUrl = await uploadBrandingMutation.mutateAsync({
        apiPath: '/api/upload/organization-header-image',
        formData,
      });
      setEditFormData((prev) => ({ ...prev, branding_header_image_url: headerUrl }));
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translate('errorUploadCover'));
    } finally {
      setUploadingHeaderImage(false);
    }
  };

  const reportGuardError = (file: File | undefined): boolean => {
    if (!user?.organization_id) {
      setPageError(translate('errorOrganizationId'));
      return true;
    }
    if (!file) {
      return true;
    }
    const fileError = validateImageFile(file, translate);
    if (fileError) {
      setPageError(fileError);
      return true;
    }
    return false;
  };

  const handleRoomTypeImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
  ) => {
    const file = event.target.files?.[0];
    if (reportGuardError(file)) {
      return;
    }
    const rooms = editFormData.default_room_config ?? [];
    const room = rooms[index];
    if (!room) {
      setPageError(translate('errorRoomTypeNotFound'));
      return;
    }
    await doRoomImageUpload({ file: file as File, room, index, rooms });
  };

  const doRoomImageUpload = async ({
    file,
    room,
    index,
    rooms,
  }: {
    file: File;
    room: DefaultRoomConfigItem;
    index: number;
    rooms: DefaultRoomConfigItem[];
  }) => {
    const roomKey = room.id ?? String(index);
    const roomName =
      room.name && room.name.trim() !== '' ? room.name.trim() : `kamertype_${index}_${Date.now()}`;
    setUploadingRoomTypeImages((prev) => ({ ...prev, [roomKey]: true }));
    setPageError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', user!.organization_id as string);
      formData.append('roomTypeName', roomName);
      const imageUrl = await uploadBrandingMutation.mutateAsync({
        apiPath: '/api/upload/room-type-image',
        formData,
      });
      const updated = [...rooms];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('default_room_config', updated);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translate('errorUploadRoomPhoto'));
    } finally {
      setUploadingRoomTypeImages((prev) => ({ ...prev, [roomKey]: false }));
    }
  };

  const handleExtraImageUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
    index: number,
  ) => {
    const file = event.target.files?.[0];
    if (reportGuardError(file)) {
      return;
    }
    const extras = editFormData.extras_config ?? [];
    const extra = extras[index];
    if (!extra) {
      setPageError(translate('errorExtraNotFound'));
      return;
    }
    await doExtraImageUpload({ file: file as File, extra, index, extras });
  };

  const doExtraImageUpload = async ({
    file,
    extra,
    index,
    extras,
  }: {
    file: File;
    extra: ExtraConfigItem;
    index: number;
    extras: ExtraConfigItem[];
  }) => {
    const extraKey = extra.id ?? String(index);
    const extraName =
      extra.name && extra.name.trim() !== '' ? extra.name.trim() : `extra_${index}_${Date.now()}`;
    setUploadingExtraImages((prev) => ({ ...prev, [extraKey]: true }));
    setPageError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('organizationId', user!.organization_id as string);
      formData.append('extraName', extraName);
      const imageUrl = await uploadBrandingMutation.mutateAsync({
        apiPath: '/api/upload/extra-image',
        formData,
      });
      const updated = [...extras];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('extras_config', updated);
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translate('errorUploadExtraPhoto'));
    } finally {
      setUploadingExtraImages((prev) => ({ ...prev, [extraKey]: false }));
    }
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  const currentLogoUrl = resolveCurrentLogoUrl(editFormData, settings);
  const currentIconUrl =
    'branding_icon_url' in editFormData
      ? editFormData.branding_icon_url
      : settings?.branding_icon_url;
  const currentHeaderImageUrl =
    editFormData.branding_header_image_url ?? settings?.branding_header_image_url;

  const sharedSectionProps: SectionProps = {
    settings,
    editFormData,
    editingSection,
    saving,
    onEdit: handleEditSection,
    onCancel: handleCancelEdit,
    onSave: handleSaveSettings,
    onInputChange: handleInputChange,
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-instellingen" />
      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <PageTitle title={translate('page.title')} className="mb-8" />
          {success && (
            <div className="mb-6 rounded-md border border-green-200 bg-green-50 p-4">
              <div className="text-green-700">{success}</div>
            </div>
          )}
          {pageError && (
            <div className="mb-6 rounded-md border border-red-200 bg-red-50 p-4">
              <div className="text-red-700">{pageError}</div>
            </div>
          )}
          <div className="space-y-6">
            <WelcomeSection {...sharedSectionProps} />
            <BrandingSection
              {...sharedSectionProps}
              uploadingLogo={uploadingLogo}
              uploadingHeaderImage={uploadingHeaderImage}
              currentLogoUrl={currentLogoUrl}
              onLogoUpload={handleLogoUpload}
              onLogoRemove={handleLogoRemove}
              uploadingIcon={uploadingIcon}
              currentIconUrl={currentIconUrl}
              onIconUpload={handleIconUpload}
              onIconRemove={handleIconRemove}
            />
            <ModalSection
              {...sharedSectionProps}
              uploadingHeaderImage={uploadingHeaderImage}
              currentHeaderImageUrl={currentHeaderImageUrl}
              onHeaderImageUpload={handleHeaderImageUpload}
            />
            <AccommodationImageSection
              {...sharedSectionProps}
              organizationId={organizationId}
              onError={setPageError}
            />
            <PersonenSection {...sharedSectionProps} />
            <OrgSpokenLanguagesSection {...sharedSectionProps} />
            <KamertekstenSection
              {...sharedSectionProps}
              uploadingRoomTypeImages={uploadingRoomTypeImages}
              onRoomImageUpload={handleRoomTypeImageUpload}
            />
            <ExtrasSection
              {...sharedSectionProps}
              uploadingExtraImages={uploadingExtraImages}
              onExtraImageUpload={handleExtraImageUpload}
            />
            <AanbetalingSection {...sharedSectionProps} />
            <BetaalmethodenSection {...sharedSectionProps} />
            <ReisinformatieSection
              {...sharedSectionProps}
              reisinformatieEditorRef={reisinformatieEditorRef}
              onInsertTemplateVariable={handleInsertTemplateVariable}
            />
            <FaqSection {...sharedSectionProps} />
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

// ─── Remaining section components ─────────────────────────────────────────────

function PersonenSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
}: SectionProps) {
  const translate = useTranslations('bookings.settings');
  const currentPersons = editFormData.persons_config ?? [];
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('persons.title')}
        sectionKey="personen"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
        saveDisabled={editingSection === 'personen' && !personsAreValid(currentPersons)}
      />
      {editingSection === 'personen' ? (
        <PersonsEditTable
          persons={currentPersons}
          onChange={(updated) => onInputChange('persons_config', updated)}
          onAdd={() => {
            onInputChange('persons_config', [
              ...currentPersons,
              {
                id: generateId('person'),
                name: '',
                description: '',
                active: true,
                sortOrder: currentPersons.length,
                order: currentPersons.length,
                price_rule: { kind: 'none' },
                room_places: 1,
                label_singular: '',
              },
            ]);
          }}
        />
      ) : (
        <PersonsReadTable persons={settings?.persons_config ?? []} />
      )}
    </div>
  );
}

interface KamertekstenSectionProps extends SectionProps {
  uploadingRoomTypeImages: Record<string, boolean>;
  onRoomImageUpload: (event: React.ChangeEvent<HTMLInputElement>, index: number) => void;
}

function KamertekstenSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  uploadingRoomTypeImages,
  onRoomImageUpload,
}: KamertekstenSectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('rooms.sectionTitle')}
        sectionKey="standaard-kamerteksten"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      {editingSection === 'standaard-kamerteksten' ? (
        <RoomsEditTable
          rooms={editFormData.default_room_config ?? []}
          uploadingRoomTypeImages={uploadingRoomTypeImages}
          onChange={(updated) => onInputChange('default_room_config', updated)}
          onAdd={() => {
            const currentConfig = editFormData.default_room_config ?? [];
            onInputChange('default_room_config', [
              ...currentConfig,
              {
                id: generateId('room'),
                name: '',
                description_1: '',
                description_2: '',
                description_3: '',
                image_url: null,
              },
            ]);
          }}
          onImageUpload={onRoomImageUpload}
        />
      ) : (
        <RoomsReadTable rooms={settings?.default_room_config ?? []} />
      )}
    </div>
  );
}

interface ExtrasSectionProps extends SectionProps {
  uploadingExtraImages: Record<string, boolean>;
  onExtraImageUpload: (event: React.ChangeEvent<HTMLInputElement>, index: number) => void;
}

function ExtrasSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  uploadingExtraImages,
  onExtraImageUpload,
}: ExtrasSectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('extras.title')}
        sectionKey="extras"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
        saveDisabled={
          editingSection === 'extras' && !extrasAreValid(editFormData.extras_config ?? [])
        }
      />
      {editingSection === 'extras' ? (
        <ExtrasEditTable
          extras={editFormData.extras_config ?? []}
          uploadingExtraImages={uploadingExtraImages}
          onChange={(updated) => onInputChange('extras_config', updated)}
          onAdd={() => {
            const currentConfig = editFormData.extras_config ?? [];
            onInputChange('extras_config', [
              ...currentConfig,
              {
                id: generateId('extra'),
                name: '',
                text_field_1: '',
                text_field_2: '',
                text_field_3: '',
                price_per_person: 0,
                order: currentConfig.length,
                image_url: null,
              },
            ]);
          }}
          onImageUpload={onExtraImageUpload}
        />
      ) : (
        <ExtrasReadTable extras={settings?.extras_config ?? []} />
      )}
    </div>
  );
}

function FaqSection({
  settings,
  editFormData,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
}: SectionProps) {
  const translate = useTranslations('bookings.settings');
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title={translate('faq.title')}
        sectionKey="faq"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      {editingSection === 'faq' ? (
        <FaqEditTable
          faqs={editFormData.faq_default ?? []}
          onChange={(updated) => onInputChange('faq_default', updated)}
          onAdd={() => {
            const currentConfig = editFormData.faq_default ?? [];
            const nextOrder =
              currentConfig.length > 0
                ? Math.max(...currentConfig.map((item) => item.order ?? 0)) + 1
                : currentConfig.length + 1;
            onInputChange('faq_default', [
              ...currentConfig,
              { id: generateId('faq'), order: nextOrder, question: '', answer: '' },
            ]);
          }}
        />
      ) : (
        <FaqReadTable faqs={settings?.faq_default ?? []} />
      )}
    </div>
  );
}
