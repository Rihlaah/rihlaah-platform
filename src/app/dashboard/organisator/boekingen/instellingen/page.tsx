'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

import DOMPurify from 'dompurify';

import { userService } from '@/lib/database';
import { getCurrentOrganizationId } from '@/lib/storage/organization-storage';
import { supabase } from '@/lib/supabase/client';
import TemplateVariableToolbar from '@/components/booking/TemplateVariableToolbar';
import InputField from '@/components/forms/InputField';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import RichTextEditor from '@/components/ui/RichTextEditor';

import type { RichTextEditorRef } from '@/components/ui/RichTextEditor';

// ─── Domain interfaces ────────────────────────────────────────────────────────

interface DefaultRoomConfigItem {
  id?: string;
  name: string;
  description_1?: string | null;
  description_2?: string | null;
  description_3?: string | null;
  image_url?: string | null;
}

interface PersonConfigItem {
  id?: string;
  name: string;
  description?: string;
  active?: boolean;
  sortOrder?: number;
  order?: number;
}

interface ExtraConfigItem {
  id?: string;
  name: string;
  text_field_1?: string;
  text_field_2?: string;
  text_field_3?: string;
  price_per_person?: number;
  order?: number;
  image_url?: string | null;
}

interface FaqItem {
  id?: string;
  order?: number;
  question: string;
  answer: string;
}

interface ModalConfig {
  promotion_label?: string;
  [key: string]: string | undefined;
}

interface PaymentProvidersConfig {
  [key: string]: boolean;
}

interface OrganizationBookingSettings {
  id?: string;
  organization_id?: string;
  branding_logo_url?: string | null;
  branding_header_image_url?: string | null;
  branding_primary_color?: string | null;
  branding_secondary_color?: string | null;
  branding_background_color?: string | null;
  branding_header_background_color?: string | null;
  branding_button_color?: string | null;
  branding_text_color?: string | null;
  welcome_text?: string | null;
  persons_config?: PersonConfigItem[] | null;
  roomtypes_config?: unknown;
  extras_config?: ExtraConfigItem[] | null;
  deposit_enabled_default?: boolean;
  deposit_percentage_default?: number | null;
  payment_providers_default?: PaymentProvidersConfig | null;
  modal_config?: ModalConfig | null;
  longinfo_default?: string | null;
  faq_default?: FaqItem[] | null;
  default_room_config?: DefaultRoomConfigItem[] | null;
  created_at?: string;
  updated_at?: string;
}

interface AuthenticatedUser {
  id: string;
  organization_id?: string;
  [key: string]: unknown;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function buildEdgeFunctionUrl(path: string): string {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!supabaseUrl) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL not configured');
  }
  return `${supabaseUrl.replace(/\/$/, '')}${path}`;
}

async function getAccessToken(): Promise<string> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session?.access_token) {
    throw new Error('No session found');
  }
  return session.access_token;
}

async function extractApiErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const errorData = await response.json();
    return (errorData.error?.message as string) || fallback;
  } catch {
    return `HTTP ${response.status}: ${response.statusText}`;
  }
}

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

function buildPayload(
  editFormData: OrganizationBookingSettings,
): Partial<OrganizationBookingSettings> {
  const payload: Partial<OrganizationBookingSettings> = {};

  for (const rawKey of Object.keys(editFormData)) {
    const key = rawKey as keyof OrganizationBookingSettings;
    const value = editFormData[key];
    if (value === undefined) {
      continue;
    }
    if (ARRAY_KEYS_NEEDING_ID_STRIP.includes(key) && Array.isArray(value)) {
      (payload as Record<string, unknown>)[key] = stripIdFromArrayField(value);
    } else {
      (payload as Record<string, unknown>)[key] = value;
    }
  }

  return payload;
}

function resolvePersonOrder(person: PersonConfigItem, fallbackIndex: number): number {
  if (person.sortOrder !== undefined) {
    return person.sortOrder;
  }
  if (person.order !== undefined) {
    return person.order;
  }
  return fallbackIndex;
}

function normalizePersons(persons: PersonConfigItem[]): PersonConfigItem[] {
  return persons.map((person, index) => ({
    id: person.id ?? generateId('person'),
    name: person.name ?? '',
    description: person.description ?? '',
    active: person.active !== undefined ? person.active : true,
    sortOrder: resolvePersonOrder(person, index),
    order: person.order !== undefined ? person.order : index,
  }));
}

function normalizeExtras(extras: ExtraConfigItem[]): ExtraConfigItem[] {
  return extras.map((extra, index) => ({
    id: extra.id ?? generateId('extra'),
    name: extra.name ?? '',
    text_field_1: extra.text_field_1 ?? '',
    text_field_2: extra.text_field_2 ?? '',
    text_field_3: extra.text_field_3 ?? '',
    price_per_person: extra.price_per_person ?? 0,
    order: extra.order !== undefined ? extra.order : index,
    image_url: extra.image_url ?? null,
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

function validateImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Alleen JPEG, PNG, WebP en SVG bestanden zijn toegestaan';
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'Bestand is te groot. Maximum 5MB toegestaan';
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
          <SpinnerIcon className="mr-2 -ml-1 h-4 w-4" />
          {uploadingLabel}
        </>
      ) : (
        <>
          <UploadIcon className="mr-2 h-4 w-4" />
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
  const activeClass = 'bg-yellow-400 text-gray-800 hover:bg-yellow-500';
  const disabledClass = 'cursor-not-allowed bg-gray-300 text-gray-500';

  return (
    <label
      htmlFor={labelFor}
      className={`inline-flex cursor-pointer items-center rounded px-3 py-1.5 text-xs transition-colors ${uploading ? disabledClass : activeClass}`}
    >
      {uploading ? (
        <>
          <SpinnerIcon className="mr-1 -ml-1 h-3 w-3" />
          Uploaden...
        </>
      ) : (
        <>
          <UploadIcon className="mr-1 h-3 w-3" />
          {hasExisting ? 'Vervangen' : 'Uploaden'}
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
}

function SectionHeader({
  title,
  sectionKey,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
}: SectionHeaderProps) {
  const isEditing = editingSection === sectionKey;

  return (
    <div className="mb-4 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <SectionTitle title={title} />
        {!isEditing && (
          <button
            type="button"
            onClick={() => onEdit(sectionKey)}
            className="transition-opacity hover:opacity-80"
          >
            <Image
              src="/icons/Edit_icon.png"
              alt="Bewerken"
              width={25}
              height={30}
              className="h-[30px] w-[25px]"
            />
          </button>
        )}
      </div>
      {isEditing && (
        <div className="flex space-x-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded border border-yellow-400 bg-white px-4 py-2 text-sm text-yellow-400 transition-colors hover:bg-yellow-50"
          >
            Annuleer
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
          >
            {saving ? 'Opslaan...' : 'Opslaan'}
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
        className={`mt-0.5 ml-0.5 h-5 w-5 rounded-full bg-white transition-transform ${active ? 'translate-x-5' : ''}`}
      />
    </div>
  );
}

// ─── Personen table sub-components ────────────────────────────────────────────

interface PersonsEditTableProps {
  persons: PersonConfigItem[];
  onChange: (updated: PersonConfigItem[]) => void;
  onAdd: () => void;
}

function PersonsEditTable({ persons, onChange, onAdd }: PersonsEditTableProps) {
  function updatePerson(index: number, patch: Partial<PersonConfigItem>) {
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
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Omschrijving</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Actief</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
            </tr>
          </thead>
          <tbody>
            {persons.length > 0 ? (
              persons.map((person, index) => (
                <tr key={person.id ?? index} className="border-b border-gray-100">
                  <td className="px-4 py-2">
                    <InputField
                      type="number"
                      value={resolvePersonOrder(person, index)}
                      onChange={(value: string) =>
                        updatePerson(index, {
                          sortOrder: parseInt(value) || index,
                          order: parseInt(value) || index,
                        })
                      }
                    />
                  </td>
                  <td className="px-4 py-2">
                    <InputField
                      type="text"
                      value={person.name ?? ''}
                      onChange={(value: string) => updatePerson(index, { name: value })}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <InputField
                      type="text"
                      value={person.description ?? ''}
                      onChange={(value: string) => updatePerson(index, { description: value })}
                    />
                  </td>
                  <td className="px-4 py-2">
                    <label className="relative inline-flex cursor-pointer items-center">
                      <input
                        type="checkbox"
                        checked={person.active !== false}
                        onChange={(evt) => updatePerson(index, { active: evt.target.checked })}
                        className="peer sr-only"
                      />
                      <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
                    </label>
                  </td>
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => removePerson(index)}
                      className="text-red-500 transition-colors hover:text-red-700"
                      title="Verwijderen"
                    >
                      <DeleteIcon />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-4 text-center text-gray-500">
                  Geen personen geconfigureerd
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        <AddIcon />
        <span>+ Type toevoegen</span>
      </button>
    </div>
  );
}

interface PersonsReadTableProps {
  persons: PersonConfigItem[];
}

function PersonsReadTable({ persons }: PersonsReadTableProps) {
  const sorted = [...persons]
    .filter((person) => person.active !== false)
    .sort((personA, personB) => {
      const orderA = personA.sortOrder ?? personA.order ?? 0;
      const orderB = personB.sortOrder ?? personB.order ?? 0;
      return orderA - orderB;
    });

  return (
    <div className="overflow-x-auto">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Omschrijving</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Actief</th>
          </tr>
        </thead>
        <tbody>
          {sorted.length > 0 ? (
            sorted.map((person, index) => (
              <tr key={person.id ?? index} className="border-b border-gray-100">
                <td className="px-4 py-2 text-gray-600">{resolvePersonOrder(person, index + 1)}</td>
                <td className="px-4 py-2 text-gray-600">{person.name || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{person.description || '-'}</td>
                <td className="px-4 py-2 text-gray-600">
                  <ToggleDisplay active={person.active !== false} />
                </td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                Geen personen geconfigureerd
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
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
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-left font-bold text-gray-800">Kamertype Naam</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 1</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 2</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 3</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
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
                        placeholder="Bijv. 2-persoonskamer"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <div className="space-y-2">
                        {room.image_url ? (
                          <Image
                            src={room.image_url}
                            alt={`Foto voor ${room.name || 'kamertype'}`}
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
                            aria-label={`Foto uploaden voor ${room.name || 'kamertype'}`}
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
                        placeholder="Description 1"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.description_2 ?? ''}
                        onChange={(value: string) => updateRoom(index, { description_2: value })}
                        placeholder="Description 2"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <InputField
                        type="text"
                        value={room.description_3 ?? ''}
                        onChange={(value: string) => updateRoom(index, { description_3: value })}
                        placeholder="Description 3"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => removeRoom(index)}
                        className="text-red-500 transition-colors hover:text-red-700"
                        title="Verwijderen"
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
                  Geen kamerteksten geconfigureerd
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        <AddIcon />
        <span>+ Kamertekst toevoegen</span>
      </button>
    </div>
  );
}

interface RoomsReadTableProps {
  rooms: DefaultRoomConfigItem[];
}

function RoomsReadTable({ rooms }: RoomsReadTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-left font-bold text-gray-800">Kamertype Naam</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 1</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 2</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekst 3</th>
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
                      alt={`Foto voor ${room.name || 'kamertype'}`}
                      width={100}
                      height={100}
                      className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                    />
                  ) : (
                    <span className="text-sm text-gray-400">Geen foto</span>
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
                Geen kamerteksten geconfigureerd
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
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
        <div className="space-y-2">
          {extra.image_url ? (
            <Image
              src={extra.image_url}
              alt={`Foto voor ${extra.name || 'extra'}`}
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
              aria-label={`Foto uploaden voor ${extra.name || 'extra'}`}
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
        <button
          type="button"
          onClick={() => onRemove(index)}
          className="text-red-500 transition-colors hover:text-red-700"
          title="Verwijderen"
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
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 1</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 2</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 3</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Prijs per persoon</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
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
                <td colSpan={8} className="px-4 py-4 text-center text-gray-500">
                  Geen extra&apos;s geconfigureerd
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        <AddIcon />
        <span>+ Extra toevoegen</span>
      </button>
    </div>
  );
}

interface ExtrasReadTableProps {
  extras: ExtraConfigItem[];
}

function ExtrasReadTable({ extras }: ExtrasReadTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Naam</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Foto</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 1</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 2</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Tekstveld 3</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Prijs per persoon</th>
          </tr>
        </thead>
        <tbody>
          {extras.length > 0 ? (
            extras.map((extra, index) => (
              <tr key={extra.id ?? index} className="border-b border-gray-100">
                <td className="px-4 py-2 text-gray-600">{extra.order ?? index + 1}</td>
                <td className="px-4 py-2 text-gray-600">{extra.name || '-'}</td>
                <td className="px-4 py-2">
                  {extra.image_url ? (
                    <Image
                      src={extra.image_url}
                      alt={`Foto voor ${extra.name || 'extra'}`}
                      width={100}
                      height={100}
                      className="max-h-[100px] max-w-[100px] rounded border border-gray-200 bg-white object-cover p-1"
                    />
                  ) : (
                    <span className="text-sm text-gray-400">Geen foto</span>
                  )}
                </td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_1 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_2 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">{extra.text_field_3 || '-'}</td>
                <td className="px-4 py-2 text-gray-600">&euro;{extra.price_per_person ?? '0'}</td>
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={7} className="px-4 py-4 text-center text-gray-500">
                Geen extra&apos;s geconfigureerd
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

// ─── FAQ table sub-components ──────────────────────────────────────────────────

interface FaqEditTableProps {
  faqs: FaqItem[];
  onChange: (updated: FaqItem[]) => void;
  onAdd: () => void;
}

function FaqEditTable({ faqs, onChange, onAdd }: FaqEditTableProps) {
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
      <div className="overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-200">
              <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Antwoord</th>
              <th className="px-4 py-2 text-left font-bold text-gray-800">Acties</th>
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
                      title="Verwijderen"
                    >
                      <DeleteIcon />
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={4} className="px-4 py-4 text-center text-gray-500">
                  Geen FAQ&apos;s geconfigureerd
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        onClick={onAdd}
        className="mt-4 flex items-center space-x-2 rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500"
      >
        <AddIcon />
        <span>+ Vraag toevoegen</span>
      </button>
    </div>
  );
}

interface FaqReadTableProps {
  faqs: FaqItem[];
}

function FaqReadTable({ faqs }: FaqReadTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="px-4 py-2 text-left font-bold text-gray-800">Volgorde</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Vraag</th>
            <th className="px-4 py-2 text-left font-bold text-gray-800">Antwoord</th>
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
                Geen FAQ&apos;s geconfigureerd
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Welkomsttekst"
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
          className="min-h-[100px] w-full rounded-lg border border-yellow-400 p-3 focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
          placeholder="Welkomsttekst voor de boekingspagina..."
        />
      ) : (
        <div className="border-b border-dashed border-yellow-400 pb-1 whitespace-pre-line text-gray-600">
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
}: BrandingSectionProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Branding"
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
        />
        <BrandingColorField
          label="Header en footer"
          field="branding_header_background_color"
          placeholder="#f2eadf"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label="Pagina-achtergrondkleur"
          field="branding_background_color"
          placeholder="#f0f7f3"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label="Modal-achtergrondkleur"
          field="branding_secondary_color"
          placeholder="#f5efe7"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label="Knopkleur"
          field="branding_button_color"
          placeholder="#b38944"
          editingSection={editingSection}
          editFormData={editFormData}
          settings={settings}
          onInputChange={onInputChange}
        />
        <BrandingColorField
          label="Algemene Tekstkleur"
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
}

function BrandingLogoField({
  editingSection,
  settings,
  currentLogoUrl,
  uploadingLogo,
  onLogoUpload,
}: BrandingLogoFieldProps) {
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">Bedrijfslogo</p>
      {editingSection === 'branding' ? (
        <div className="space-y-3">
          {currentLogoUrl ? (
            <Image
              src={currentLogoUrl}
              alt="Huidig logo"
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
              aria-label="Bedrijfslogo uploaden"
              className="hidden"
              id="logo-upload-input"
            />
            <UploadButton
              uploading={uploadingLogo}
              hasExisting={!!currentLogoUrl}
              labelFor="logo-upload-input"
              uploadingLabel="Uploaden..."
              replaceLabel="Logo vervangen"
              uploadLabel="Logo uploaden"
            />
          </div>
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
              alt="Bedrijfslogo"
              width={200}
              height={100}
              className="mb-2 max-h-[100px] max-w-[200px] rounded border border-gray-200 bg-white object-contain p-2"
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              Geen logo ge&uuml;pload
            </p>
          )}
        </div>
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Reisinformatie-modal"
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
          <p className="mb-1 font-bold text-gray-800">Promotielabel</p>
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
              placeholder="Mega deal!"
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              {settings?.modal_config?.promotion_label || '-'}
            </p>
          )}
        </div>
        {[1, 2, 3, 4, 5].map((num) => (
          <div key={num}>
            <p className="mb-1 font-bold text-gray-800">Tekstveld {num}</p>
            {editingSection === 'modal' ? (
              <InputField
                type="text"
                value={editFormData.modal_config?.[`text_field_${num}`] ?? ''}
                onChange={(value: string) =>
                  onInputChange('modal_config', {
                    ...(editFormData.modal_config ?? {}),
                    [`text_field_${num}`]: value,
                  })
                }
                placeholder={`Tekstveld ${num}`}
              />
            ) : (
              <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
                {settings?.modal_config?.[`text_field_${num}`] || '-'}
              </p>
            )}
          </div>
        ))}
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
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">Omslagfoto</p>
      {editingSection === 'modal' ? (
        <div className="space-y-3">
          {currentHeaderImageUrl ? (
            <Image
              src={currentHeaderImageUrl}
              alt="Huidige omslagfoto"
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
              aria-label="Omslagfoto uploaden"
              className="hidden"
              id="header-image-upload-input"
            />
            <UploadButton
              uploading={uploadingHeaderImage}
              hasExisting={!!currentHeaderImageUrl}
              labelFor="header-image-upload-input"
              uploadingLabel="Uploaden..."
              replaceLabel="Omslagfoto vervangen"
              uploadLabel="Omslagfoto uploaden"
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
              alt="Omslagfoto"
              width={300}
              height={150}
              className="mb-2 max-h-[150px] max-w-[300px] rounded border border-gray-200 bg-white object-cover p-2"
            />
          ) : (
            <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
              Geen omslagfoto ge&uuml;pload
            </p>
          )}
        </div>
      )}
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Aanbetaling"
        sectionKey="aanbetaling"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="space-y-4">
        <div className="flex items-center space-x-4">
          <p className="font-bold text-gray-800">Actief</p>
          {editingSection === 'aanbetaling' ? (
            <label className="relative inline-flex cursor-pointer items-center">
              <input
                type="checkbox"
                checked={editFormData.deposit_enabled_default ?? false}
                onChange={(evt) => onInputChange('deposit_enabled_default', evt.target.checked)}
                className="peer sr-only"
              />
              <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
            </label>
          ) : (
            <ToggleDisplay active={settings?.deposit_enabled_default ?? false} />
          )}
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">Percentage</p>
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Betaalmethoden"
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
              <p className="font-bold text-gray-800">{method}</p>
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
                  <div className="peer h-6 w-11 rounded-full bg-gray-200 peer-checked:bg-yellow-400 peer-focus:ring-4 peer-focus:ring-yellow-300 peer-focus:outline-none after:absolute after:top-[2px] after:left-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white" />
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Reisinformatie"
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
              Variabelen invoegen:
            </label>
            <TemplateVariableToolbar onInsert={onInsertTemplateVariable} />
            <p className="mt-2 text-xs text-gray-500">
              Klik op een variabele om deze in te voegen op de cursor positie in de editor
              hierboven.
            </p>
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

// ─── Upload handlers ───────────────────────────────────────────────────────────

async function uploadImageToApi(apiPath: string, formData: FormData): Promise<string> {
  const response = await fetch(apiPath, { method: 'POST', body: formData });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error((errorData.error as string) || 'Upload mislukt');
  }

  const data = await response.json();
  return data.url as string;
}

// ─── Main page component ───────────────────────────────────────────────────────

export default function BoekingenInstellingenPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthenticatedUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [settings, setSettings] = useState<OrganizationBookingSettings | null>(null);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<OrganizationBookingSettings>({});
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingHeaderImage, setUploadingHeaderImage] = useState(false);
  const [uploadingRoomTypeImages, setUploadingRoomTypeImages] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingExtraImages, setUploadingExtraImages] = useState<Record<string, boolean>>({});
  const reisinformatieEditorRef = useRef<RichTextEditorRef>(null);

  const loadSettings = useCallback(async (organizationId: string) => {
    try {
      setLoading(true);
      setPageError(null);
      const accessToken = await getAccessToken();
      const params = new URLSearchParams({ organization_id: organizationId });
      const url = `${buildEdgeFunctionUrl('/functions/v1/organizer-settings-booking')}?${params}`;
      const response = await fetch(url, {
        method: 'GET',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      });
      if (!response.ok) {
        const errorMessage = await extractApiErrorMessage(response, 'Failed to load settings');
        throw new Error(errorMessage);
      }
      const data = await response.json();
      setSettings((data.data as OrganizationBookingSettings) || {});
    } catch (err: unknown) {
      console.error('Error loading settings:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het laden van de instellingen',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const getUser = async () => {
      try {
        const {
          data: { user: authUser },
        } = await supabase.auth.getUser();
        if (!authUser) {
          router.push('/login');
          return;
        }
        const userData = await userService.getById(authUser.id, getCurrentOrganizationId());
        if (!userData) {
          router.push('/login');
          return;
        }
        setUser(userData as unknown as AuthenticatedUser);
        if (userData?.organization_id) {
          await loadSettings(userData.organization_id as string);
        }
      } catch (err: unknown) {
        console.error('Error getting user:', err);
        router.push('/login');
      } finally {
        setLoading(false);
      }
    };

    getUser();
  }, [router, loadSettings]);

  const handleSaveSettings = async () => {
    if (!user?.organization_id) {
      return;
    }
    try {
      setSaving(true);
      setPageError(null);
      setSuccess(null);
      const accessToken = await getAccessToken();
      const params = new URLSearchParams({ organization_id: user.organization_id });
      const url = `${buildEdgeFunctionUrl('/functions/v1/organizer-settings-booking')}?${params}`;
      const payload = buildPayload(editFormData);
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const errorMessage = await extractApiErrorMessage(response, 'Failed to save settings');
        throw new Error(errorMessage);
      }
      const data = await response.json();
      setSettings(data.data as OrganizationBookingSettings);
      setEditingSection(null);
      setEditFormData({});
      setSuccess('Instellingen succesvol opgeslagen');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      console.error('Error saving settings:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het opslaan van de instellingen',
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
      setEditFormData({ ...settings });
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
    const validationError = validateImageFile(file);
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
      const logoUrl = await uploadImageToApi('/api/upload/organization-logo', formData);
      setSettings((prev) => (prev ? { ...prev, branding_logo_url: logoUrl } : null));
      setEditFormData((prev) => ({ ...prev, branding_logo_url: logoUrl }));
      await loadSettings(user.organization_id as string);
    } catch (err: unknown) {
      console.error('Error uploading logo:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van het logo',
      );
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleHeaderImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user?.organization_id) {
      return;
    }
    const validationError = validateImageFile(file);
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
      const headerUrl = await uploadImageToApi('/api/upload/organization-header-image', formData);
      setSettings((prev) => (prev ? { ...prev, branding_header_image_url: headerUrl } : null));
      setEditFormData((prev) => ({ ...prev, branding_header_image_url: headerUrl }));
      await loadSettings(user.organization_id as string);
    } catch (err: unknown) {
      console.error('Error uploading header image:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van de omslagfoto',
      );
    } finally {
      setUploadingHeaderImage(false);
    }
  };

  const reportGuardError = (file: File | undefined): boolean => {
    if (!user?.organization_id) {
      setPageError('Organisatie ID ontbreekt');
      return true;
    }
    if (!file) {
      return true;
    }
    const fileError = validateImageFile(file);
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
      setPageError('Kamertype niet gevonden');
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
      const imageUrl = await uploadImageToApi('/api/upload/room-type-image', formData);
      const updated = [...rooms];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('default_room_config', updated);
    } catch (err: unknown) {
      console.error('Error uploading room type image:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van de kamertype foto',
      );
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
      setPageError('Extra niet gevonden');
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
      const imageUrl = await uploadImageToApi('/api/upload/extra-image', formData);
      const updated = [...extras];
      updated[index] = { ...updated[index], image_url: imageUrl };
      handleInputChange('extras_config', updated);
    } catch (err: unknown) {
      console.error('Error uploading extra image:', err);
      setPageError(
        err instanceof Error
          ? err.message
          : 'Er is een fout opgetreden bij het uploaden van de extra foto',
      );
    } finally {
      setUploadingExtraImages((prev) => ({ ...prev, [extraKey]: false }));
    }
  };

  if (loading) {
    return <LoadingSkeleton />;
  }

  const currentLogoUrl = editFormData.branding_logo_url ?? settings?.branding_logo_url;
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
          <PageTitle title="Boeking-instellingen" className="mb-8" />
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
            />
            <ModalSection
              {...sharedSectionProps}
              uploadingHeaderImage={uploadingHeaderImage}
              currentHeaderImageUrl={currentHeaderImageUrl}
              onHeaderImageUpload={handleHeaderImageUpload}
            />
            <PersonenSection {...sharedSectionProps} />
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Personen"
        sectionKey="personen"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      {editingSection === 'personen' ? (
        <PersonsEditTable
          persons={editFormData.persons_config ?? []}
          onChange={(updated) => onInputChange('persons_config', updated)}
          onAdd={() => {
            const currentConfig = editFormData.persons_config ?? [];
            onInputChange('persons_config', [
              ...currentConfig,
              {
                id: generateId('person'),
                name: '',
                description: '',
                active: true,
                sortOrder: currentConfig.length,
                order: currentConfig.length,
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Standaard Kamerteksten"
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Extra's"
        sectionKey="extras"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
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
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow">
      <SectionHeader
        title="Veelgestelde vragen"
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
