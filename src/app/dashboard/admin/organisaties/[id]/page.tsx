'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { createAuthUser } from '@/lib/auth/auth-admin';
import {
  organisatieService,
  organisatorService,
  organizationSubscriptionService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { supabase } from '@/lib/supabase/client';
import AdminHeader from '@/components/layout/AdminHeader';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';

import type {
  Organisatie,
  Organisator,
  OrganisatorFormData,
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  SubscriptionPlan,
} from '@/lib/types';
import type { User } from '@supabase/supabase-js';

// ---- Types ----

interface DbUser {
  id: string;
}

interface OrganisatorLimit {
  current: number;
  max: number | null;
}

// ---- Helper functions ----

function formatDate(dateString: string | null | undefined): string {
  if (!dateString) {
    return '-';
  }
  try {
    const options: Intl.DateTimeFormatOptions = {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    };
    return new Date(dateString).toLocaleDateString('nl-NL', options);
  } catch (error) {
    console.error('Error formatting date:', dateString, error);
    return '-';
  }
}

function formatDateForInput(dateString: string | null | undefined): string {
  if (!dateString) {
    return '';
  }
  try {
    return new Date(dateString).toISOString().split('T')[0];
  } catch (error) {
    console.error('Error formatting date for input:', dateString, error);
    return '';
  }
}

function getTodayString(): string {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function resolveSubscriptionData(
  rawSubscription:
    | OrganizationSubscriptionWithDetails
    | OrganizationSubscriptionWithDetails[]
    | null,
): OrganizationSubscriptionWithDetails | null {
  if (!rawSubscription) {
    return null;
  }
  if (Array.isArray(rawSubscription) && rawSubscription.length > 0) {
    return rawSubscription[0];
  }
  if (!Array.isArray(rawSubscription)) {
    return rawSubscription;
  }
  return null;
}

function getOrganisatorStatusClass(status: string): string {
  if (status === 'actief') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactief') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function getOrganisatieStatusClass(status: string): string {
  if (status === 'actief') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactief') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function getSubscriptionStatusClass(status: string | undefined): string {
  if (status === 'actief') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'verlopen') {
    return 'bg-red-100 text-red-800';
  }
  if (status === 'geannuleerd') {
    return 'bg-gray-100 text-gray-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function buildEnforcementSuccessMessage(
  baseMessage: string,
  enforcementResult: { deactivated: number; message: string } | null,
): string {
  if (enforcementResult && enforcementResult.deactivated > 0) {
    return `${baseMessage} ${enforcementResult.message}`;
  }
  return baseMessage;
}

function isOrganisatorLimitReached(limit: OrganisatorLimit | null): boolean {
  if (!limit) {
    return false;
  }
  if (limit.max === -1 || limit.max === null) {
    return false;
  }
  return limit.current >= limit.max;
}

function buildOrganisatorLimitLabel(
  limit: OrganisatorLimit | null,
  organisators: Organisator[],
): string {
  if (!limit) {
    const activeCount = organisators.filter(
      (organisator) => organisator.status === 'actief',
    ).length;
    return `Actieve organisatoren: ${activeCount} (geen abonnement)`;
  }
  if (limit.max === -1) {
    return `Actieve organisatoren: ${limit.current} (onbeperkt)`;
  }
  return `Actieve organisatoren: ${limit.current}/${limit.max}`;
}

// ---- Sub-components ----

function LoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <Logo size="2xl" showTagline={true} className="mb-4" />
        <p className="text-gray-500">Laden...</p>
      </div>
    </div>
  );
}

interface NotFoundScreenProps {
  onBack: () => void;
}

function NotFoundScreen({ onBack }: NotFoundScreenProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50">
      <div className="text-center">
        <h1 className="mb-4 text-2xl font-bold text-gray-800">Organisatie niet gevonden</h1>
        <button
          onClick={onBack}
          className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
        >
          Terug naar organisaties
        </button>
      </div>
    </div>
  );
}

function EditPencilIcon() {
  return (
    <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
      <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
    </svg>
  );
}

interface SectionCardProps {
  title: string;
  isEditing: boolean;
  children: React.ReactNode;
}

function SectionCard({ title, isEditing, children }: SectionCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <SectionTitle title={title} className="mb-0" />
        {isEditing && <EditPencilIcon />}
      </div>
      {children}
    </div>
  );
}

interface EditableFieldProps {
  label: string;
  name: string;
  value: string;
  type?: string;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  displayValue?: string;
}

function EditableField({
  label,
  name,
  value,
  type = 'text',
  isEditing,
  onChange,
  displayValue,
}: EditableFieldProps) {
  const shown = displayValue !== undefined ? displayValue : value;
  if (isEditing) {
    return (
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
        <input
          type={type}
          name={name}
          value={value}
          onChange={onChange}
          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
      </div>
    );
  }
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      <p className="text-gray-800">{shown || '-'}</p>
    </div>
  );
}

interface PageHeaderButtonsProps {
  isEditing: boolean;
  isSaving: boolean;
  onBack: () => void;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSave: () => void;
  onDelete: () => void;
}

function PageHeaderButtons({
  isEditing,
  isSaving,
  onBack,
  onEdit,
  onCancelEdit,
  onSave,
  onDelete,
}: PageHeaderButtonsProps) {
  return (
    <div className="flex space-x-4">
      <button
        onClick={onBack}
        className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
      >
        Terug
      </button>
      {isEditing ? (
        <div className="flex space-x-2">
          <button
            onClick={onCancelEdit}
            className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
          >
            Annuleren
          </button>
          <button
            onClick={onSave}
            disabled={isSaving}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSaving ? 'Opslaan...' : 'Opslaan'}
          </button>
        </div>
      ) : (
        <div className="flex space-x-3">
          <button
            onClick={onEdit}
            className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500"
          >
            Bewerken
          </button>
          <button
            onClick={onDelete}
            className="rounded-md bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700"
          >
            Verwijderen
          </button>
        </div>
      )}
    </div>
  );
}

interface OrganisatieGegevensProps {
  organisatie: Organisatie;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function OrganisatieGegevens({ organisatie, isEditing, onChange }: OrganisatieGegevensProps) {
  return (
    <SectionCard title="Organisatiegegevens" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Bedrijfsnaam</label>
            <input
              type="text"
              name="bedrijfsnaam"
              value={organisatie.bedrijfsnaam}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="Bedrijfsnaam" value={organisatie.bedrijfsnaam} />
        )}
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Adres</label>
            <input
              type="text"
              name="adres"
              value={organisatie.adres}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="Adres" value={organisatie.adres} />
        )}
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">E-mail adres</label>
            <input
              type="email"
              name="email"
              value={organisatie.email}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="E-mail adres" value={organisatie.email} />
        )}
        <EditableField
          label="Postcode"
          name="postcode"
          value={organisatie.postcode}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Telefoon"
          name="telefoon"
          type="tel"
          value={organisatie.telefoon || ''}
          displayValue={organisatie.telefoon || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Plaats"
          name="plaats"
          value={organisatie.plaats}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Mobiel"
          name="mobiel"
          type="tel"
          value={organisatie.mobiel || ''}
          displayValue={organisatie.mobiel || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
          {isEditing ? (
            <select
              name="status"
              value={organisatie.status}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            >
              <option value="actief">Actief</option>
              <option value="inactief">Inactief</option>
              <option value="pending">Pending</option>
            </select>
          ) : (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getOrganisatieStatusClass(organisatie.status)}`}
            >
              {organisatie.status}
            </span>
          )}
        </div>
      </div>
    </SectionCard>
  );
}

interface ContactpersoonProps {
  organisatie: Organisatie;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function Contactpersoon({ organisatie, isEditing, onChange }: ContactpersoonProps) {
  return (
    <SectionCard title="Contactpersoon" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Naam</label>
          {isEditing ? (
            <div className="space-y-2">
              <input
                type="text"
                name="contact_voornaam"
                value={organisatie.contact_voornaam}
                onChange={onChange}
                placeholder="Voornaam"
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
              <input
                type="text"
                name="contact_achternaam"
                value={organisatie.contact_achternaam}
                onChange={onChange}
                placeholder="Achternaam"
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
            </div>
          ) : (
            <p className="text-gray-800">
              {organisatie.contact_voornaam} {organisatie.contact_achternaam}
            </p>
          )}
        </div>
        <EditableField
          label="E-mailadres"
          name="contact_email"
          type="email"
          value={organisatie.contact_email || ''}
          displayValue={organisatie.contact_email || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Mobiel"
          name="contact_mobiel"
          type="tel"
          value={organisatie.contact_mobiel || ''}
          displayValue={organisatie.contact_mobiel || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
      </div>
    </SectionCard>
  );
}

interface FacturatiegegevensProps {
  organisatie: Organisatie;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function Facturatiegegevens({ organisatie, isEditing, onChange }: FacturatiegegevensProps) {
  return (
    <SectionCard title="Facturatiegegevens" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <EditableField
          label="IBAN"
          name="iban"
          value={organisatie.iban || ''}
          displayValue={organisatie.iban || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="BTW-nummer"
          name="btw_nummer"
          value={organisatie.btw_nummer || ''}
          displayValue={organisatie.btw_nummer || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="E-mail adres"
          name="facturatie_email"
          type="email"
          value={organisatie.facturatie_email || ''}
          displayValue={organisatie.facturatie_email || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="KVK-nummer"
          name="kvk_nummer"
          value={organisatie.kvk_nummer || ''}
          displayValue={organisatie.kvk_nummer || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
      </div>
    </SectionCard>
  );
}

interface AbonnementsplanProps {
  subscription: OrganizationSubscriptionWithDetails | null;
  subscriptionPlans: SubscriptionPlan[];
  subscriptionFormData: OrganizationSubscriptionFormData;
  isEditing: boolean;
  isSaving: boolean;
  subscriptionError: string;
  subscriptionSuccess: string;
  onEdit: () => void;
  onCancel: () => void;
  onSave: () => void;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
  onStartDateChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

interface SubscriptionPlanFieldProps {
  isEditing: boolean;
  planId: string;
  planNaam: string | undefined;
  subscriptionPlans: SubscriptionPlan[];
  onInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function SubscriptionPlanField({
  isEditing,
  planId,
  planNaam,
  subscriptionPlans,
  onInputChange,
}: SubscriptionPlanFieldProps) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">Huidig plan</label>
      {isEditing ? (
        <select
          name="plan_id"
          value={planId}
          onChange={onInputChange}
          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        >
          <option value="">Selecteer een plan</option>
          {subscriptionPlans.map((plan) => (
            <option key={plan.id} value={plan.id}>
              {plan.naam}
            </option>
          ))}
        </select>
      ) : (
        <p className="font-medium text-gray-800">{planNaam || 'Geen abonnement'}</p>
      )}
    </div>
  );
}

interface SubscriptionStatusFieldProps {
  isEditing: boolean;
  formStatus: string;
  status: string | undefined;
  onInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function SubscriptionStatusField({
  isEditing,
  formStatus,
  status,
  onInputChange,
}: SubscriptionStatusFieldProps) {
  const displayStatus = status
    ? status.charAt(0).toUpperCase() + status.slice(1)
    : 'Geen abonnement';

  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
      {isEditing ? (
        <select
          name="status"
          value={formStatus}
          onChange={onInputChange}
          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        >
          <option value="actief">Actief</option>
          <option value="inactief">Inactief</option>
          <option value="verlopen">Verlopen</option>
          <option value="geannuleerd">Geannuleerd</option>
        </select>
      ) : (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getSubscriptionStatusClass(status)}`}
        >
          {displayStatus}
        </span>
      )}
    </div>
  );
}

interface SubscriptionDateFieldProps {
  label: string;
  fieldName: string;
  isEditing: boolean;
  formValue: string;
  displayDate: string | null | undefined;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

function SubscriptionDateField({
  label,
  fieldName,
  isEditing,
  formValue,
  displayDate,
  onChange,
}: SubscriptionDateFieldProps) {
  return (
    <div>
      <label className="mb-1 block text-sm font-medium text-gray-700">{label}</label>
      {isEditing ? (
        <input
          type="date"
          name={fieldName}
          value={formValue ? formatDateForInput(formValue) : ''}
          onChange={onChange}
          className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
      ) : (
        <p className="text-gray-800">{displayDate ? formatDate(displayDate) : '-'}</p>
      )}
    </div>
  );
}

interface AbonnementsplanActionsProps {
  isSaving: boolean;
  onCancel: () => void;
  onSave: () => void;
}

function AbonnementsplanActions({ isSaving, onCancel, onSave }: AbonnementsplanActionsProps) {
  return (
    <div className="mt-6 flex justify-end space-x-3">
      <button
        onClick={onCancel}
        className="rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
      >
        Annuleren
      </button>
      <button
        onClick={onSave}
        disabled={isSaving}
        className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:opacity-50"
      >
        {isSaving ? 'Opslaan...' : 'Opslaan'}
      </button>
    </div>
  );
}

interface AbonnementsplanHeaderProps {
  isEditing: boolean;
  onEdit: () => void;
}

function AbonnementsplanHeader({ isEditing, onEdit }: AbonnementsplanHeaderProps) {
  return (
    <div className="mb-4 flex items-center justify-between">
      <SectionTitle title="Abonnementsplan" className="mb-0" />
      <div className="flex items-center space-x-2">
        {isEditing && <EditPencilIcon />}
        {!isEditing && (
          <button
            onClick={onEdit}
            className="text-yellow-400 transition-colors hover:text-yellow-600"
          >
            <svg className="h-[40px] w-[40px]" fill="currentColor" viewBox="0 0 20 20">
              <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}

function Abonnementsplan({
  subscription,
  subscriptionPlans,
  subscriptionFormData,
  isEditing,
  isSaving,
  subscriptionError,
  subscriptionSuccess,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  onStartDateChange,
}: AbonnementsplanProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <AbonnementsplanHeader isEditing={isEditing} onEdit={onEdit} />

      {subscriptionError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
          {subscriptionError}
        </div>
      )}

      {subscriptionSuccess && (
        <div className="mb-4 rounded-md border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-600">
          {subscriptionSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <SubscriptionPlanField
          isEditing={isEditing}
          planId={subscriptionFormData.plan_id}
          planNaam={subscription?.plan?.naam}
          subscriptionPlans={subscriptionPlans}
          onInputChange={onInputChange}
        />
        <SubscriptionDateField
          label="Startdatum"
          fieldName="start_datum"
          isEditing={isEditing}
          formValue={subscriptionFormData.start_datum}
          displayDate={subscription?.start_datum}
          onChange={onStartDateChange}
        />
        <SubscriptionDateField
          label="Einddatum"
          fieldName="eind_datum"
          isEditing={isEditing}
          formValue={subscriptionFormData.eind_datum}
          displayDate={subscription?.eind_datum}
          onChange={onInputChange as (e: React.ChangeEvent<HTMLInputElement>) => void}
        />
        <SubscriptionStatusField
          isEditing={isEditing}
          formStatus={subscriptionFormData.status}
          status={subscription?.status}
          onInputChange={onInputChange}
        />
      </div>

      {isEditing && (
        <AbonnementsplanActions isSaving={isSaving} onCancel={onCancel} onSave={onSave} />
      )}
    </div>
  );
}

interface OrganisatorsTableProps {
  organisators: Organisator[];
  organisatorLimit: OrganisatorLimit | null;
  showAddForm: boolean;
  newOrganisator: OrganisatorFormData;
  isSaving: boolean;
  onToggleAddForm: () => void;
  onCancelAdd: () => void;
  onAdd: () => void;
  onRowClick: (organisator: Organisator) => void;
  onNewOrganisatorChange: (field: keyof OrganisatorFormData, value: string) => void;
}

function OrganisatorsTable({
  organisators,
  organisatorLimit,
  showAddForm,
  newOrganisator,
  isSaving,
  onToggleAddForm,
  onCancelAdd,
  onAdd,
  onRowClick,
  onNewOrganisatorChange,
}: OrganisatorsTableProps) {
  const isAtLimit = isOrganisatorLimitReached(organisatorLimit);
  const limitLabel = buildOrganisatorLimitLabel(organisatorLimit, organisators);
  const isAddDisabled =
    isSaving || !newOrganisator.voornaam || !newOrganisator.achternaam || !newOrganisator.email;

  const organisatorColumns: Column<Organisator>[] = [
    { header: 'Voornaam', accessor: 'voornaam' },
    { header: 'Achternaam', accessor: 'achternaam' },
    { header: 'E-mailadres', accessor: 'email' },
    {
      header: 'Mobiel',
      render: (item: Organisator) => (
        <span className="text-base text-gray-900">{item.mobiel || '-'}</span>
      ),
    },
    {
      header: 'Status',
      render: (item: Organisator) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${getOrganisatorStatusClass(item.status)}`}
        >
          {item.status}
        </span>
      ),
    },
  ];

  return (
    <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <SectionTitle title="Organisator" className="mb-0" />
          <p className="mt-1 text-sm text-gray-600">{limitLabel}</p>
        </div>
        <button
          onClick={onToggleAddForm}
          disabled={isAtLimit}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Toevoegen
        </button>
      </div>

      {showAddForm && (
        <div className="mb-6 rounded-lg bg-gray-50 p-4">
          <h3 className="text-md mb-4 font-medium text-gray-800">Nieuwe organisator toevoegen</h3>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              placeholder="Voornaam"
              value={newOrganisator.voornaam}
              onChange={(e) => onNewOrganisatorChange('voornaam', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Achternaam"
              value={newOrganisator.achternaam}
              onChange={(e) => onNewOrganisatorChange('achternaam', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="email"
              placeholder="E-mail"
              value={newOrganisator.email}
              onChange={(e) => onNewOrganisatorChange('email', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="tel"
              placeholder="Mobiel"
              value={newOrganisator.mobiel}
              onChange={(e) => onNewOrganisatorChange('mobiel', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <select
              value={newOrganisator.status}
              onChange={(e) => onNewOrganisatorChange('status', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            >
              <option value="actief">Actief</option>
              <option value="inactief">Inactief</option>
              <option value="pending">Pending</option>
            </select>
          </div>
          <div className="mt-4 flex justify-end space-x-2">
            <button
              onClick={onCancelAdd}
              className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
            >
              Annuleren
            </button>
            <button
              onClick={onAdd}
              disabled={isAddDisabled}
              className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSaving ? 'Toevoegen...' : 'Toevoegen'}
            </button>
          </div>
        </div>
      )}

      {organisators.length > 0 ? (
        <DashboardTable
          data={organisators}
          columns={organisatorColumns}
          onRowClick={onRowClick}
          getRowId={(item: Organisator) => item.id}
        />
      ) : (
        <div className="py-8 text-center text-gray-500">
          <svg
            className="mx-auto mb-4 h-12 w-12 text-gray-300"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197m13.5-9a2.5 2.5 0 11-5 0 2.5 2.5 0 015 0z"
            />
          </svg>
          <p className="mb-2 text-lg font-medium text-gray-700">Geen organisators gevonden</p>
          <p className="text-sm text-gray-500">
            Klik op &quot;Toevoegen&quot; om een nieuwe organisator toe te voegen.
          </p>
        </div>
      )}
    </div>
  );
}

interface DeleteOrganisatieModalProps {
  bedrijfsnaam: string;
  deleteConfirmation: string;
  isDeleting: boolean;
  onConfirmationChange: (value: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}

function DeleteOrganisatieModal({
  bedrijfsnaam,
  deleteConfirmation,
  isDeleting,
  onConfirmationChange,
  onCancel,
  onDelete,
}: DeleteOrganisatieModalProps) {
  return (
    <div className="bg-opacity-50 fixed inset-0 z-50 flex items-center justify-center bg-black">
      <div className="mx-4 w-full max-w-md rounded-lg bg-white p-6">
        <div className="mb-4 flex items-center">
          <div className="mx-auto flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-red-100">
            <svg
              className="h-6 w-6 text-red-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 19.5c-.77.833.192 2.5 1.732 2.5z"
              />
            </svg>
          </div>
        </div>

        <div className="mb-6 text-center">
          <h3 className="mb-2 text-lg font-medium text-gray-900">Organisatie verwijderen</h3>
          <p className="mb-4 text-sm text-gray-500">
            Weet je zeker dat je de organisatie <strong>&quot;{bedrijfsnaam}&quot;</strong> wilt
            verwijderen?
          </p>
          <p className="mb-4 text-sm text-red-600">
            <strong>Waarschuwing:</strong> Dit zal ook alle organisators, gebruikers en abonnementen
            van deze organisatie verwijderen. Deze actie kan niet ongedaan worden gemaakt.
          </p>
          <p className="mb-4 text-sm text-gray-700">
            Typ <strong>&quot;verwijder&quot;</strong> om te bevestigen:
          </p>

          <input
            type="text"
            value={deleteConfirmation}
            onChange={(e) => onConfirmationChange(e.target.value)}
            placeholder="verwijder"
            className="w-full rounded-md border border-gray-300 px-3 py-2 focus:border-red-500 focus:ring-2 focus:ring-red-500 focus:outline-none"
            autoFocus
          />
        </div>

        <div className="flex space-x-3">
          <button
            onClick={onCancel}
            className="flex-1 rounded-md bg-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-400"
            disabled={isDeleting}
          >
            Annuleren
          </button>
          <button
            onClick={onDelete}
            disabled={isDeleting || deleteConfirmation !== 'verwijder'}
            className="flex-1 rounded-md bg-red-600 px-4 py-2 text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isDeleting ? 'Verwijderen...' : 'Verwijderen'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- Async data helpers (outside component) ----

async function fetchOrganisatorLimits(
  organisatieId: string,
  accessToken: string,
): Promise<{ maxOrganisatoren: number | null } | null> {
  const response = await fetch(`/api/subscription-plans/limits?organisatie_id=${organisatieId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error('Failed to fetch limits');
  }
  const { limits } = await response.json();
  return limits;
}

async function loadOrganisatorLimit(organisatieId: string): Promise<OrganisatorLimit> {
  const currentCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);
  const { data: sessionData } = await supabase.auth.getSession();

  if (!sessionData.session?.access_token) {
    throw new Error('No session found');
  }

  const limits = await fetchOrganisatorLimits(organisatieId, sessionData.session.access_token);
  return {
    current: currentCount,
    max: limits?.maxOrganisatoren ?? null,
  };
}

async function deactivateExpiredSubscription(
  subscriptionData: OrganizationSubscriptionWithDetails,
  organisatieData: Organisatie,
  organisatieId: string,
): Promise<void> {
  const todayString = getTodayString();
  const endDate = subscriptionData.eind_datum;

  if (subscriptionData.status !== 'actief' || !endDate || endDate >= todayString) {
    return;
  }

  await organizationSubscriptionService.update(subscriptionData.id, { status: 'inactief' });

  if (organisatieData.status === 'actief') {
    await organisatieService.update(organisatieId, { status: 'inactief' });
  }
}

async function fixInactiveOrganisatorsIfNeeded(
  organisatieData: Organisatie,
  organisatorsData: Organisator[],
  organisatieId: string,
): Promise<boolean> {
  if (organisatieData.status !== 'inactief') {
    return false;
  }
  const activeCount = organisatorsData.filter(
    (organisator) => organisator.status === 'actief',
  ).length;
  if (activeCount === 0) {
    return false;
  }
  const result = await organisatieService.ensureOrganisatorsInactive(organisatieId);
  return result.deactivated > 0;
}

async function deactivateIfNoActiveSubscription(
  organisatieData: Organisatie,
  organisatieId: string,
): Promise<boolean> {
  if (organisatieData.status !== 'actief') {
    return false;
  }
  const hasActiveSubscription =
    await organizationSubscriptionService.hasActiveSubscription(organisatieId);
  if (hasActiveSubscription) {
    return false;
  }
  await organisatieService.update(organisatieId, { status: 'inactief' });
  return true;
}

async function sendOrganisatorActivationEmail(email: string, voornaam: string): Promise<void> {
  const emailResponse = await fetch('/api/auth/send-organizer-activation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email,
      firstName: voornaam || 'Beste gebruiker',
    }),
  });
  if (!emailResponse.ok) {
    const errorData = await emailResponse.json();
    console.error('Failed to send activation email:', errorData.error);
  }
}

// ---- Main component ----

export default function OrganisatieProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [organisatie, setOrganisatie] = useState<Organisatie | null>(null);
  const [organisators, setOrganisators] = useState<Organisator[]>([]);
  const [editing, setEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [showAddOrganisator, setShowAddOrganisator] = useState(false);
  const [newOrganisator, setNewOrganisator] = useState<OrganisatorFormData>({
    voornaam: '',
    achternaam: '',
    email: '',
    mobiel: '',
    status: 'actief',
  });

  const [subscription, setSubscription] = useState<OrganizationSubscriptionWithDetails | null>(
    null,
  );
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [editingSubscription, setEditingSubscription] = useState(false);
  const [subscriptionFormData, setSubscriptionFormData] =
    useState<OrganizationSubscriptionFormData>({
      plan_id: '',
      start_datum: '',
      eind_datum: '',
      status: 'actief',
    });
  const [subscriptionSaving, setSubscriptionSaving] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState('');
  const [subscriptionSuccess, setSubscriptionSuccess] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [showSubscriptionErrorModal, setShowSubscriptionErrorModal] = useState(false);
  const [organisatorLimit, setOrganisatorLimit] = useState<OrganisatorLimit | null>(null);

  const router = useRouter();
  const params = useParams();
  const organisatieId = params.id as string;

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      setUser(authUser);

      if (!authUser) {
        router.push('/login');
        setLoading(false);
        return;
      }

      try {
        const dbUserData = await userService.getById(authUser.id);
        setDbUser(dbUserData);
      } catch (err) {
        console.error('Error fetching database user:', err);
      }

      setLoading(false);
    };

    getUser();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        router.push('/login');
      } else {
        setUser(session.user);
      }
    });

    return () => authSubscription.unsubscribe();
  }, [router]);

  const loadData = useCallback(async () => {
    if (!organisatieId) {
      return;
    }

    try {
      setLoading(true);
      await loadCoreData();
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Er is een fout opgetreden bij het laden van de gegevens.');
    } finally {
      setLoading(false);
    }
  }, [organisatieId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCoreData = async () => {
    const [organisatieData, organisatorsData, plansData] = await Promise.all([
      organisatieService.getById(organisatieId),
      organisatorService.getByOrganisatieId(organisatieId),
      subscriptionPlanService.getAll(),
    ]);

    setOrganisatie(organisatieData);
    setOrganisators(organisatorsData);
    setSubscriptionPlans(plansData);

    await applyOrganisatieStatusFixes(organisatieData, organisatorsData);
    await loadAndApplyOrganisatorLimit();
    await loadAndApplySubscription(organisatieData);
  };

  const applyOrganisatieStatusFixes = async (
    organisatieData: Organisatie,
    organisatorsData: Organisator[],
  ) => {
    const deactivated = await deactivateIfNoActiveSubscription(organisatieData, organisatieId);
    if (deactivated) {
      const updated = await organisatieService.getById(organisatieId);
      setOrganisatie(updated);
      const updatedOrganisators = await organisatorService.getByOrganisatieId(organisatieId);
      setOrganisators(updatedOrganisators);
      return;
    }

    const organisatorsFixed = await fixInactiveOrganisatorsIfNeeded(
      organisatieData,
      organisatorsData,
      organisatieId,
    );
    if (organisatorsFixed) {
      const updatedOrganisators = await organisatorService.getByOrganisatieId(organisatieId);
      setOrganisators(updatedOrganisators);
    }
  };

  const loadAndApplyOrganisatorLimit = async () => {
    try {
      const limit = await loadOrganisatorLimit(organisatieId);
      setOrganisatorLimit(limit);
    } catch (limitError) {
      console.error('Error loading organisator limit:', limitError);
      const currentCount = await organisatorService.getActiveCountByOrganisatieId(organisatieId);
      setOrganisatorLimit({ current: currentCount, max: null });
    }
  };

  const loadAndApplySubscription = async (organisatieData: Organisatie) => {
    try {
      const rawSubscription =
        await organizationSubscriptionService.getByOrganisatieId(organisatieId);
      const subscriptionData = resolveSubscriptionData(rawSubscription);
      setSubscription(subscriptionData);

      if (!subscriptionData) {
        return;
      }

      await deactivateExpiredSubscription(subscriptionData, organisatieData, organisatieId);
      await reloadAfterExpiry(subscriptionData);
    } catch (subError) {
      console.error('Error loading subscription:', subError);
    }
  };

  const reloadAfterExpiry = async (subscriptionData: OrganizationSubscriptionWithDetails) => {
    const todayString = getTodayString();
    if (
      subscriptionData.status !== 'actief' ||
      !subscriptionData.eind_datum ||
      subscriptionData.eind_datum >= todayString
    ) {
      return;
    }

    const updatedOrg = await organisatieService.getById(organisatieId);
    setOrganisatie(updatedOrg);
    const updatedOrganisators = await organisatorService.getByOrganisatieId(organisatieId);
    setOrganisators(updatedOrganisators);
    const updatedRawSubscription =
      await organizationSubscriptionService.getByOrganisatieId(organisatieId);
    setSubscription(resolveSubscriptionData(updatedRawSubscription));
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, organisatieId, loadData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!organisatie) {
      return;
    }
    const { name, value } = e.target;
    setOrganisatie((prev) => (prev ? { ...prev, [name]: value } : null));
  };

  const handleSave = async () => {
    if (!organisatie) {
      return;
    }

    try {
      setIsSaving(true);
      setError('');
      await organisatieService.update(organisatie.id, {
        bedrijfsnaam: organisatie.bedrijfsnaam,
        adres: organisatie.adres,
        email: organisatie.email,
        postcode: organisatie.postcode,
        telefoon: organisatie.telefoon,
        plaats: organisatie.plaats,
        mobiel: organisatie.mobiel,
        status: organisatie.status,
        contactVoornaam: organisatie.contact_voornaam,
        contactAchternaam: organisatie.contact_achternaam,
        contactMobiel: organisatie.contact_mobiel,
        contactEmail: organisatie.contact_email,
        iban: organisatie.iban,
        btwNummer: organisatie.btw_nummer,
        facturatieEmail: organisatie.facturatie_email,
        kvkNummer: organisatie.kvk_nummer,
        abonnementsplan: organisatie.abonnementsplan ?? undefined,
      });
      setEditing(false);
      await loadData();
    } catch (err) {
      console.error('Error saving organisatie:', err);
      handleSaveError(err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveError = (err: unknown) => {
    if (err instanceof Error && err.message === 'NO_ACTIVE_SUBSCRIPTION') {
      setShowSubscriptionErrorModal(true);
      setError('');
    } else {
      setError(
        `Er is een fout opgetreden bij het opslaan: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
      );
    }
  };

  const handleAddOrganisator = async () => {
    if (!organisatie) {
      return;
    }

    try {
      setIsSaving(true);
      setError('');

      const creatorId = await resolveCreatorId();
      const randomPassword = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
      const authUserId = await createAuthUser(newOrganisator.email, randomPassword);

      await organisatorService.createWithUser(
        organisatie.id,
        newOrganisator,
        authUserId,
        creatorId,
        true,
      );

      try {
        await sendOrganisatorActivationEmail(newOrganisator.email, newOrganisator.voornaam);
      } catch (emailError) {
        console.error('Error sending activation email:', emailError);
      }

      const organisatorsData = await organisatorService.getByOrganisatieId(organisatie.id);
      setOrganisators(organisatorsData);
      resetNewOrganisatorForm();
      setShowAddOrganisator(false);
    } catch (err) {
      console.error('Error adding organisator:', err);
      handleAddOrganisatorError(err);
    } finally {
      setIsSaving(false);
    }
  };

  const resolveCreatorId = async (): Promise<string | null> => {
    if (dbUser?.id) {
      return dbUser.id;
    }
    if (!user) {
      return null;
    }
    try {
      const dbUserData = await userService.getById(user.id);
      setDbUser(dbUserData);
      return dbUserData?.id || null;
    } catch (err) {
      console.error('Error fetching dbUser:', err);
      return null;
    }
  };

  const handleAddOrganisatorError = (err: unknown) => {
    if (err instanceof Error && err.message.includes('abonnementsplan')) {
      setError(err.message);
    } else {
      setError('Er is een fout opgetreden bij het toevoegen van de organisator.');
    }
  };

  const resetNewOrganisatorForm = () => {
    setNewOrganisator({
      voornaam: '',
      achternaam: '',
      email: '',
      mobiel: '',
      status: 'actief',
    });
  };

  const handleEditSubscription = () => {
    if (subscription) {
      setSubscriptionFormData({
        plan_id: subscription.plan_id,
        start_datum: subscription.start_datum,
        eind_datum: subscription.eind_datum,
        status: subscription.status,
      });
    } else {
      setSubscriptionFormData({ plan_id: '', start_datum: '', eind_datum: '', status: 'actief' });
    }
    setEditingSubscription(true);
    setSubscriptionError('');
    setSubscriptionSuccess('');
  };

  const handleSubscriptionInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>,
  ) => {
    const { name, value } = e.target;
    setSubscriptionFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleStartDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const startDate = e.target.value;
    if (!startDate) {
      setSubscriptionFormData((prev) => ({ ...prev, start_datum: startDate }));
      return;
    }
    const start = new Date(startDate);
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    setSubscriptionFormData((prev) => ({
      ...prev,
      start_datum: startDate,
      eind_datum: end.toISOString().split('T')[0],
    }));
  };

  const handleSubscriptionSave = async () => {
    if (!organisatie) {
      return;
    }

    try {
      setSubscriptionSaving(true);
      setSubscriptionError('');
      setSubscriptionSuccess('');

      const enforcementResult = await saveSubscription(organisatie.id);

      const activeSubscription = await organizationSubscriptionService.getByOrganisatieId(
        organisatie.id,
      );
      setSubscription(activeSubscription);
      await loadData();

      const successMessage = buildEnforcementSuccessMessage(
        'Abonnement succesvol bijgewerkt.',
        enforcementResult,
      );
      setSubscriptionSuccess(successMessage);
      setEditingSubscription(false);
    } catch (err) {
      console.error('Error saving subscription:', err);
      setSubscriptionError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSubscriptionSaving(false);
    }
  };

  const saveSubscription = async (
    orgId: string,
  ): Promise<{ deactivated: number; message: string } | null> => {
    if (subscription) {
      const result = await organizationSubscriptionService.update(
        subscription.id,
        subscriptionFormData,
      );
      return (
        (result as { enforcementResult?: { deactivated: number; message: string } })
          .enforcementResult ?? null
      );
    }
    await organizationSubscriptionService.create(subscriptionFormData, orgId);
    return null;
  };

  const handleDeleteOrganization = async () => {
    if (deleteConfirmation !== 'verwijder') {
      setError('Je moet "verwijder" typen om de organisatie te verwijderen.');
      return;
    }
    if (!organisatie) {
      return;
    }

    try {
      setDeleting(true);
      setError('');

      const response = await fetch(`/api/organisaties/${organisatie.id}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete organisatie');
      }

      await response.json();
      router.push('/dashboard/admin/organisaties');
    } catch (err) {
      console.error('Error deleting organization:', err);
      setError(
        `Er is een fout opgetreden bij het verwijderen van de organisatie: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleOrganisatorRowClick = (organisator: Organisator) => {
    if (!organisatie) {
      return;
    }
    router.push(`/dashboard/admin/organisaties/${organisatie.id}/organisator/${organisator.id}`);
  };

  const handleNewOrganisatorChange = (field: keyof OrganisatorFormData, value: string) => {
    setNewOrganisator((prev) => ({ ...prev, [field]: value }));
  };

  if (loading) {
    return <LoadingScreen />;
  }

  if (!organisatie) {
    return <NotFoundScreen onBack={() => router.push('/dashboard/admin/organisaties')} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organisaties" />

      <PageContainer>
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title={organisatie.bedrijfsnaam} subtitle="Organisatieprofiel" />
          <PageHeaderButtons
            isEditing={editing}
            isSaving={isSaving}
            onBack={() => router.push('/dashboard/admin/organisaties')}
            onEdit={() => setEditing(true)}
            onCancelEdit={() => setEditing(false)}
            onSave={handleSave}
            onDelete={() => setShowDeleteModal(true)}
          />
        </div>

        {error && (
          <div className="mb-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
            {error}
          </div>
        )}

        <div className="space-y-8">
          <OrganisatieGegevens
            organisatie={organisatie}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <Contactpersoon
            organisatie={organisatie}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <Facturatiegegevens
            organisatie={organisatie}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <Abonnementsplan
            subscription={subscription}
            subscriptionPlans={subscriptionPlans}
            subscriptionFormData={subscriptionFormData}
            isEditing={editingSubscription}
            isSaving={subscriptionSaving}
            subscriptionError={subscriptionError}
            subscriptionSuccess={subscriptionSuccess}
            onEdit={handleEditSubscription}
            onCancel={() => setEditingSubscription(false)}
            onSave={handleSubscriptionSave}
            onInputChange={handleSubscriptionInputChange}
            onStartDateChange={handleStartDateChange}
          />
        </div>

        <OrganisatorsTable
          organisators={organisators}
          organisatorLimit={organisatorLimit}
          showAddForm={showAddOrganisator}
          newOrganisator={newOrganisator}
          isSaving={isSaving}
          onToggleAddForm={() => setShowAddOrganisator(!showAddOrganisator)}
          onCancelAdd={() => setShowAddOrganisator(false)}
          onAdd={handleAddOrganisator}
          onRowClick={handleOrganisatorRowClick}
          onNewOrganisatorChange={handleNewOrganisatorChange}
        />
      </PageContainer>

      {showDeleteModal && (
        <DeleteOrganisatieModal
          bedrijfsnaam={organisatie.bedrijfsnaam}
          deleteConfirmation={deleteConfirmation}
          isDeleting={deleting}
          onConfirmationChange={setDeleteConfirmation}
          onCancel={() => {
            setShowDeleteModal(false);
            setDeleteConfirmation('');
          }}
          onDelete={handleDeleteOrganization}
        />
      )}

      <StandardModal
        isOpen={showSubscriptionErrorModal}
        title="Geen actief abonnement"
        onClose={() => setShowSubscriptionErrorModal(false)}
      >
        <div className="text-center">
          <p className="mb-4 text-lg text-gray-800">
            Organisatie heeft geen actieve abonnementsplan. Activeer het abonnement voor de
            organisatie, om de organisatie te kunnen activeren.
          </p>
        </div>
      </StandardModal>
    </div>
  );
}
