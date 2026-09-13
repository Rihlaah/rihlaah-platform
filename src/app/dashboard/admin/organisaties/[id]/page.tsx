'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';

import { useQueryClient } from '@tanstack/react-query';

import { createAuthUser } from '@/lib/auth/auth-admin';
import { isSignedOutAuthEvent, resolveAuthLookupRedirect } from '@/lib/auth/dashboard-guard';
import {
  organizationService,
  organizationSubscriptionService,
  organizerService,
  subscriptionPlanService,
  userService,
} from '@/lib/database';
import { queryKeys } from '@/lib/query-keys';
import { sendOrganizerActivationEmail } from '@/lib/services/auth/send-organizer-activation-email';
import { supabase } from '@/lib/supabase/client';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DataField from '@/components/forms/DataField';
import AdminHeader from '@/components/layout/AdminHeader';
import Logo from '@/components/layout/Logo';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import StandardModal from '@/components/modals/StandardModal';
import { useDeleteOrganization, useUpdateOrganization } from '@/hooks/queries/useOrganizations';
import {
  useCreateOrganizationSubscription,
  useUpdateOrganizationSubscription,
} from '@/hooks/queries/useSubscriptions';

import type {
  Organization,
  OrganizationSubscriptionFormData,
  OrganizationSubscriptionWithDetails,
  Organizer,
  OrganizerFormData,
  SubscriptionPlan,
} from '@/lib/types';
import type { User } from '@supabase/supabase-js';

// ---- Types ----

interface DbUser {
  id: string;
}

interface OrganizerLimit {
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
  } catch {
    return '-';
  }
}

function formatDateForInput(dateString: string | null | undefined): string {
  if (!dateString) {
    return '';
  }
  try {
    return new Date(dateString).toISOString().split('T')[0];
  } catch {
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
    OrganizationSubscriptionWithDetails | OrganizationSubscriptionWithDetails[] | null,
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

function formatUserStatusLabel(status: string): string {
  if (status === 'active') {
    return 'Actief';
  }
  if (status === 'inactive') {
    return 'Inactief';
  }
  if (status === 'pending') {
    return 'In behandeling';
  }
  return status;
}

function getOrganizerStatusClass(status: string): string {
  if (status === 'active') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactive') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function getOrganizationStatusClass(status: string): string {
  if (status === 'active') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactive') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function getSubscriptionStatusClass(status: string | undefined): string {
  if (status === 'active') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'expired') {
    return 'bg-red-100 text-red-800';
  }
  if (status === 'cancelled') {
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

function isOrganizerLimitReached(limit: OrganizerLimit | null): boolean {
  if (!limit) {
    return false;
  }
  if (limit.max === -1 || limit.max === null) {
    return false;
  }
  return limit.current >= limit.max;
}

function buildOrganizerLimitLabel(limit: OrganizerLimit | null, organizers: Organizer[]): string {
  if (!limit) {
    const activeCount = organizers.filter((organizer) => organizer.status === 'active').length;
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

interface OrganizationGegevensProps {
  organization: Organization;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function OrganizationGegevens({ organization, isEditing, onChange }: OrganizationGegevensProps) {
  return (
    <SectionCard title="Organisatiegegevens" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Bedrijfsnaam</label>
            <input
              type="text"
              name="company_name"
              value={organization.company_name}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="Bedrijfsnaam" value={organization.company_name} />
        )}
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Adres</label>
            <input
              type="text"
              name="address"
              value={organization.address}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="Adres" value={organization.address} />
        )}
        {isEditing ? (
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">E-mailadres</label>
            <input
              type="email"
              name="email"
              value={organization.email}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
          </div>
        ) : (
          <DataField label="E-mailadres" value={organization.email} />
        )}
        <EditableField
          label="Postcode"
          name="postal_code"
          value={organization.postal_code}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Telefoon"
          name="phone"
          type="tel"
          value={organization.phone || ''}
          displayValue={organization.phone || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Stad"
          name="city"
          value={organization.city}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Mobiel"
          name="mobile"
          type="tel"
          value={organization.mobile || ''}
          displayValue={organization.mobile || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
          {isEditing ? (
            <select
              name="status"
              value={organization.status}
              onChange={onChange}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            >
              <option value="active">Actief</option>
              <option value="inactive">Inactief</option>
              <option value="pending">In behandeling</option>
            </select>
          ) : (
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getOrganizationStatusClass(organization.status)}`}
            >
              {formatUserStatusLabel(organization.status)}
            </span>
          )}
        </div>
      </div>
    </SectionCard>
  );
}

interface ContactpersoonProps {
  organization: Organization;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function Contactpersoon({ organization, isEditing, onChange }: ContactpersoonProps) {
  return (
    <SectionCard title="Contactpersoon" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Naam</label>
          {isEditing ? (
            <div className="space-y-2">
              <input
                type="text"
                name="contact_first_name"
                value={organization.contact_first_name}
                onChange={onChange}
                placeholder="Voornaam"
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
              <input
                type="text"
                name="contact_last_name"
                value={organization.contact_last_name}
                onChange={onChange}
                placeholder="Achternaam"
                className="w-full rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
              />
            </div>
          ) : (
            <p className="text-gray-800">
              {organization.contact_first_name} {organization.contact_last_name}
            </p>
          )}
        </div>
        <EditableField
          label="E-mailadres"
          name="contact_email"
          type="email"
          value={organization.contact_email || ''}
          displayValue={organization.contact_email || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="Mobiel"
          name="contact_mobile"
          type="tel"
          value={organization.contact_mobile || ''}
          displayValue={organization.contact_mobile || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
      </div>
    </SectionCard>
  );
}

interface FacturatiegegevensProps {
  organization: Organization;
  isEditing: boolean;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function Facturatiegegevens({ organization, isEditing, onChange }: FacturatiegegevensProps) {
  return (
    <SectionCard title="Facturatiegegevens" isEditing={isEditing}>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <EditableField
          label="IBAN"
          name="iban"
          value={organization.iban || ''}
          displayValue={organization.iban || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="BTW-nummer"
          name="vat_number"
          value={organization.vat_number || ''}
          displayValue={organization.vat_number || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="E-mailadres"
          name="billing_email"
          type="email"
          value={organization.billing_email || ''}
          displayValue={organization.billing_email || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
        <EditableField
          label="KVK-nummer"
          name="coc_number"
          value={organization.coc_number || ''}
          displayValue={organization.coc_number || '-'}
          isEditing={isEditing}
          onChange={onChange}
        />
      </div>
    </SectionCard>
  );
}

interface SubscriptionPlanProps {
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
  planName: string | undefined;
  subscriptionPlans: SubscriptionPlan[];
  onInputChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => void;
}

function SubscriptionPlanField({
  isEditing,
  planId,
  planName,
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
              {plan.name}
            </option>
          ))}
        </select>
      ) : (
        <p className="font-medium text-gray-800">{planName || 'Geen abonnement'}</p>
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
          <option value="active">Actief</option>
          <option value="inactive">Inactief</option>
          <option value="expired">Verlopen</option>
          <option value="cancelled">Geannuleerd</option>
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

interface SubscriptionPlanActionsProps {
  isSaving: boolean;
  onCancel: () => void;
  onSave: () => void;
}

function SubscriptionPlanActions({ isSaving, onCancel, onSave }: SubscriptionPlanActionsProps) {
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

interface SubscriptionPlanHeaderProps {
  isEditing: boolean;
  onEdit: () => void;
}

function SubscriptionPlanHeader({ isEditing, onEdit }: SubscriptionPlanHeaderProps) {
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

function SubscriptionPlan({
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
}: SubscriptionPlanProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <SubscriptionPlanHeader isEditing={isEditing} onEdit={onEdit} />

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
          planName={subscription?.plan?.name}
          subscriptionPlans={subscriptionPlans}
          onInputChange={onInputChange}
        />
        <SubscriptionDateField
          label="Startdatum"
          fieldName="start_date"
          isEditing={isEditing}
          formValue={subscriptionFormData.start_date}
          displayDate={subscription?.start_date}
          onChange={onStartDateChange}
        />
        <SubscriptionDateField
          label="Einddatum"
          fieldName="end_date"
          isEditing={isEditing}
          formValue={subscriptionFormData.end_date}
          displayDate={subscription?.end_date}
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
        <SubscriptionPlanActions isSaving={isSaving} onCancel={onCancel} onSave={onSave} />
      )}
    </div>
  );
}

interface OrganizersTableProps {
  organizers: Organizer[];
  organizerLimit: OrganizerLimit | null;
  showAddForm: boolean;
  newOrganizer: OrganizerFormData;
  isSaving: boolean;
  onToggleAddForm: () => void;
  onCancelAdd: () => void;
  onAdd: () => void;
  onRowClick: (organizer: Organizer) => void;
  onNewOrganizerChange: (field: keyof OrganizerFormData, value: string) => void;
}

function OrganizersTable({
  organizers,
  organizerLimit,
  showAddForm,
  newOrganizer,
  isSaving,
  onToggleAddForm,
  onCancelAdd,
  onAdd,
  onRowClick,
  onNewOrganizerChange,
}: OrganizersTableProps) {
  const isAtLimit = isOrganizerLimitReached(organizerLimit);
  const limitLabel = buildOrganizerLimitLabel(organizerLimit, organizers);
  const isAddDisabled =
    isSaving || !newOrganizer.first_name || !newOrganizer.last_name || !newOrganizer.email;

  const organizerColumns: Column<Organizer>[] = [
    { header: 'Voornaam', accessor: 'first_name' },
    { header: 'Achternaam', accessor: 'last_name' },
    { header: 'E-mailadres', accessor: 'email' },
    {
      header: 'Mobiel',
      render: (item: Organizer) => (
        <span className="text-base text-gray-900">{item.mobile || '-'}</span>
      ),
    },
    {
      header: 'Status',
      render: (item: Organizer) => (
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-base font-medium ${getOrganizerStatusClass(item.status)}`}
        >
          {formatUserStatusLabel(item.status)}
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
              value={newOrganizer.first_name}
              onChange={(e) => onNewOrganizerChange('first_name', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Achternaam"
              value={newOrganizer.last_name}
              onChange={(e) => onNewOrganizerChange('last_name', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="email"
              placeholder="E-mail"
              value={newOrganizer.email}
              onChange={(e) => onNewOrganizerChange('email', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <input
              type="tel"
              placeholder="Mobiel"
              value={newOrganizer.mobile}
              onChange={(e) => onNewOrganizerChange('mobile', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            />
            <select
              value={newOrganizer.status}
              onChange={(e) => onNewOrganizerChange('status', e.target.value)}
              className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
            >
              <option value="active">Actief</option>
              <option value="inactive">Inactief</option>
              <option value="pending">In behandeling</option>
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

      {organizers.length > 0 ? (
        <DashboardTable
          data={organizers}
          columns={organizerColumns}
          onRowClick={onRowClick}
          getRowId={(item: Organizer) => item.id}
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
          <p className="mb-2 text-lg font-medium text-gray-700">Geen organisatoren gevonden</p>
          <p className="text-sm text-gray-500">
            Klik op &quot;Toevoegen&quot; om een nieuwe organisator toe te voegen.
          </p>
        </div>
      )}
    </div>
  );
}

interface DeleteOrganizationModalProps {
  company_name: string;
  deleteConfirmation: string;
  isDeleting: boolean;
  onConfirmationChange: (value: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}

function DeleteOrganizationModal({
  company_name,
  deleteConfirmation,
  isDeleting,
  onConfirmationChange,
  onCancel,
  onDelete,
}: DeleteOrganizationModalProps) {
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
            Weet je zeker dat je de organisatie <strong>&quot;{company_name}&quot;</strong> wilt
            verwijderen?
          </p>
          <p className="mb-4 text-sm text-red-600">
            <strong>Waarschuwing:</strong> Dit zal ook alle organisatoren, gebruikers en
            abonnementen van deze organisatie verwijderen. Deze actie kan niet ongedaan worden
            gemaakt.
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

async function fetchOrganizerLimits(
  organizationId: string,
  accessToken: string,
): Promise<{ maxOrganizers: number | null } | null> {
  const response = await fetch(`/api/subscription-plans/limits?organization_id=${organizationId}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    throw new Error('Failed to fetch limits');
  }
  const { limits } = await response.json();
  return limits;
}

async function loadOrganizerLimit(organizationId: string): Promise<OrganizerLimit> {
  const currentCount = await organizerService.getActiveCountByOrganizationId(organizationId);
  const { data: sessionData } = await supabase.auth.getSession();

  if (!sessionData.session?.access_token) {
    throw new Error('No session found');
  }

  const limits = await fetchOrganizerLimits(organizationId, sessionData.session.access_token);
  return {
    current: currentCount,
    max: limits?.maxOrganizers ?? null,
  };
}

async function deactivateExpiredSubscription(
  subscriptionData: OrganizationSubscriptionWithDetails,
  organizationData: Organization,
  organizationId: string,
): Promise<void> {
  const todayString = getTodayString();
  const endDate = subscriptionData.end_date;

  if (subscriptionData.status !== 'active' || !endDate || endDate >= todayString) {
    return;
  }

  await organizationSubscriptionService.update(subscriptionData.id, { status: 'inactive' });

  if (organizationData.status === 'active') {
    await organizationService.update(organizationId, { status: 'inactive' });
  }
}

async function fixInactiveOrganizersIfNeeded(
  organizationData: Organization,
  organizersData: Organizer[],
  organizationId: string,
): Promise<boolean> {
  if (organizationData.status !== 'inactive') {
    return false;
  }
  const activeCount = organizersData.filter((organizer) => organizer.status === 'active').length;
  if (activeCount === 0) {
    return false;
  }
  const result = await organizationService.ensureOrganizersInactive(organizationId);
  return result.deactivated > 0;
}

async function deactivateIfNoActiveSubscription(
  organizationData: Organization,
  organizationId: string,
): Promise<boolean> {
  if (organizationData.status !== 'active') {
    return false;
  }
  const hasActiveSubscription =
    await organizationSubscriptionService.hasActiveSubscription(organizationId);
  if (hasActiveSubscription) {
    return false;
  }
  await organizationService.update(organizationId, { status: 'inactive' });
  return true;
}

// ---- Main component ----

export default function OrganizationProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [dbUser, setDbUser] = useState<DbUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [organizers, setOrganizers] = useState<Organizer[]>([]);
  const [editing, setEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [showAddOrganizer, setShowAddOrganizer] = useState(false);
  const [newOrganizer, setNewOrganizer] = useState<OrganizerFormData>({
    first_name: '',
    last_name: '',
    email: '',
    mobile: '',
    status: 'active',
  });

  const [subscription, setSubscription] = useState<OrganizationSubscriptionWithDetails | null>(
    null,
  );
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>([]);
  const [editingSubscription, setEditingSubscription] = useState(false);
  const [subscriptionFormData, setSubscriptionFormData] =
    useState<OrganizationSubscriptionFormData>({
      plan_id: '',
      start_date: '',
      end_date: '',
      status: 'active',
    });
  const [subscriptionSaving, setSubscriptionSaving] = useState(false);
  const [subscriptionError, setSubscriptionError] = useState('');
  const [subscriptionSuccess, setSubscriptionSuccess] = useState('');

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);

  const [showSubscriptionErrorModal, setShowSubscriptionErrorModal] = useState(false);
  const [organizerLimit, setOrganizerLimit] = useState<OrganizerLimit | null>(null);

  const router = useRouter();
  const params = useParams();
  const organizationId = params.id as string;
  const queryClient = useQueryClient();
  const updateOrganizationMutation = useUpdateOrganization();
  const deleteOrganizationMutation = useDeleteOrganization();
  const updateSubscriptionMutation = useUpdateOrganizationSubscription();
  const createSubscriptionMutation = useCreateOrganizationSubscription();

  useEffect(() => {
    const getUser = async () => {
      const {
        data: { user: authUser },
        error: authError,
      } = await supabase.auth.getUser();
      setUser(authUser);

      if (!authUser) {
        const redirectTarget = resolveAuthLookupRedirect({ user: authUser, error: authError });
        if (redirectTarget) {
          router.replace(redirectTarget);
        }
        setLoading(false);
        return;
      }

      try {
        const dbUserData = await userService.getById(authUser.id);
        setDbUser(dbUserData);
      } catch {
        // intentionally ignored
      }

      setLoading(false);
    };

    getUser();

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (isSignedOutAuthEvent(event)) {
        router.replace('/login');
        return;
      }
      if (session) {
        setUser(session.user);
      }
    });

    return () => authSubscription.unsubscribe();
  }, [router]);

  const loadData = useCallback(async () => {
    if (!organizationId) {
      return;
    }

    try {
      setLoading(true);
      await loadCoreData();
    } catch {
      setError('Er is een fout opgetreden bij het laden van de gegevens.');
    } finally {
      setLoading(false);
    }
  }, [organizationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadCoreData = async () => {
    const [organizationData, organizersData, plansData] = await Promise.all([
      organizationService.getById(organizationId),
      organizerService.getByOrganizationId(organizationId),
      subscriptionPlanService.getAll(),
    ]);

    setOrganization(organizationData);
    setOrganizers(organizersData);
    setSubscriptionPlans(plansData);

    await applyOrganizationStatusFixes(organizationData, organizersData);
    await loadAndApplyOrganizerLimit();
    await loadAndApplySubscription(organizationData);
  };

  const applyOrganizationStatusFixes = async (
    organizationData: Organization,
    organizersData: Organizer[],
  ) => {
    const deactivated = await deactivateIfNoActiveSubscription(organizationData, organizationId);
    if (deactivated) {
      const updated = await organizationService.getById(organizationId);
      setOrganization(updated);
      const updatedOrganizers = await organizerService.getByOrganizationId(organizationId);
      setOrganizers(updatedOrganizers);
      return;
    }

    const organizersFixed = await fixInactiveOrganizersIfNeeded(
      organizationData,
      organizersData,
      organizationId,
    );
    if (organizersFixed) {
      const updatedOrganizers = await organizerService.getByOrganizationId(organizationId);
      setOrganizers(updatedOrganizers);
    }
  };

  const loadAndApplyOrganizerLimit = async () => {
    try {
      const limit = await loadOrganizerLimit(organizationId);
      setOrganizerLimit(limit);
    } catch {
      const currentCount = await organizerService.getActiveCountByOrganizationId(organizationId);
      setOrganizerLimit({ current: currentCount, max: null });
    }
  };

  const loadAndApplySubscription = async (organizationData: Organization) => {
    try {
      const rawSubscription =
        await organizationSubscriptionService.getByOrganizationId(organizationId);
      const subscriptionData = resolveSubscriptionData(rawSubscription);
      setSubscription(subscriptionData);

      if (!subscriptionData) {
        return;
      }

      await deactivateExpiredSubscription(subscriptionData, organizationData, organizationId);
      await reloadAfterExpiry(subscriptionData);
    } catch {
      // intentionally ignored
    }
  };

  const reloadAfterExpiry = async (subscriptionData: OrganizationSubscriptionWithDetails) => {
    const todayString = getTodayString();
    if (
      subscriptionData.status !== 'active' ||
      !subscriptionData.end_date ||
      subscriptionData.end_date >= todayString
    ) {
      return;
    }

    const updatedOrg = await organizationService.getById(organizationId);
    setOrganization(updatedOrg);
    const updatedOrganizers = await organizerService.getByOrganizationId(organizationId);
    setOrganizers(updatedOrganizers);
    const updatedRawSubscription =
      await organizationSubscriptionService.getByOrganizationId(organizationId);
    setSubscription(resolveSubscriptionData(updatedRawSubscription));
  };

  useEffect(() => {
    if (user) {
      loadData();
    }
  }, [user, organizationId, loadData]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!organization) {
      return;
    }
    const { name, value } = e.target;
    setOrganization((prev) => (prev ? { ...prev, [name]: value } : null));
  };

  const handleSave = async () => {
    if (!organization) {
      return;
    }

    try {
      setIsSaving(true);
      setError('');
      await updateOrganizationMutation.mutateAsync({
        organizationId: organization.id,
        formData: {
          company_name: organization.company_name,
          address: organization.address,
          email: organization.email,
          postal_code: organization.postal_code,
          phone: organization.phone,
          city: organization.city,
          mobile: organization.mobile,
          status: organization.status,
          contactFirstName: organization.contact_first_name,
          contactLastName: organization.contact_last_name,
          contactMobile: organization.contact_mobile,
          contactEmail: organization.contact_email,
          iban: organization.iban,
          vatNumber: organization.vat_number,
          billingEmail: organization.billing_email,
          cocNumber: organization.coc_number,
          subscription_plan: organization.subscription_plan ?? undefined,
        },
      });
      setEditing(false);
      await loadData();
    } catch (err) {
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

  const handleAddOrganizer = async () => {
    if (!organization) {
      return;
    }

    try {
      setIsSaving(true);
      setError('');

      const creatorId = await resolveCreatorId();
      const randomPassword = crypto.randomUUID() + crypto.randomUUID().replace(/-/g, '');
      const authUserId = await createAuthUser(newOrganizer.email, randomPassword);

      await organizerService.createWithUser(
        organization.id,
        newOrganizer,
        authUserId,
        creatorId,
        true,
      );

      try {
        await sendOrganizerActivationEmail(newOrganizer.email, newOrganizer.first_name);
      } catch {
        // intentionally ignored
      }

      const organizersData = await organizerService.getByOrganizationId(organization.id);
      setOrganizers(organizersData);
      queryClient.invalidateQueries({
        queryKey: queryKeys.organizers.byOrganization(organization.id),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.organizations.detail(organization.id) });
      queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(organization.id) });
      resetNewOrganizerForm();
      setShowAddOrganizer(false);
    } catch (err) {
      handleAddOrganizerError(err);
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
    } catch {
      return null;
    }
  };

  const handleAddOrganizerError = (err: unknown) => {
    if (err instanceof Error && err.message.includes('subscription_plan')) {
      setError(err.message);
    } else {
      setError('Er is een fout opgetreden bij het toevoegen van de organisator.');
    }
  };

  const resetNewOrganizerForm = () => {
    setNewOrganizer({
      first_name: '',
      last_name: '',
      email: '',
      mobile: '',
      status: 'active',
    });
  };

  const handleEditSubscription = () => {
    if (subscription) {
      setSubscriptionFormData({
        plan_id: subscription.plan_id,
        start_date: subscription.start_date,
        end_date: subscription.end_date,
        status: subscription.status,
      });
    } else {
      setSubscriptionFormData({ plan_id: '', start_date: '', end_date: '', status: 'active' });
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
      setSubscriptionFormData((prev) => ({ ...prev, start_date: startDate }));
      return;
    }
    const start = new Date(startDate);
    const end = new Date(start);
    end.setFullYear(end.getFullYear() + 1);
    setSubscriptionFormData((prev) => ({
      ...prev,
      start_date: startDate,
      end_date: end.toISOString().split('T')[0],
    }));
  };

  const handleSubscriptionSave = async () => {
    if (!organization) {
      return;
    }

    try {
      setSubscriptionSaving(true);
      setSubscriptionError('');
      setSubscriptionSuccess('');

      const enforcementResult = await saveSubscription(organization.id);

      const activeSubscription = await organizationSubscriptionService.getByOrganizationId(
        organization.id,
      );
      setSubscription(activeSubscription);
      await loadData();

      const successMessage = buildEnforcementSuccessMessage(
        'Abonnement succesvol bijgewerkt.',
        enforcementResult,
      );
      setSubscriptionSuccess(successMessage);
      setEditingSubscription(false);
    } catch {
      setSubscriptionError('Er is een fout opgetreden bij het opslaan van het abonnement.');
    } finally {
      setSubscriptionSaving(false);
    }
  };

  const saveSubscription = async (
    orgId: string,
  ): Promise<{ deactivated: number; message: string } | null> => {
    if (subscription) {
      const result = await updateSubscriptionMutation.mutateAsync({
        subscriptionId: subscription.id,
        organizationId: orgId,
        formData: subscriptionFormData,
      });
      return (
        (result as { enforcementResult?: { deactivated: number; message: string } })
          .enforcementResult ?? null
      );
    }
    await createSubscriptionMutation.mutateAsync({
      organizationId: orgId,
      formData: subscriptionFormData,
    });
    return null;
  };

  const handleDeleteOrganization = async () => {
    if (deleteConfirmation !== 'verwijder') {
      setError('Je moet "verwijder" typen om de organisatie te verwijderen.');
      return;
    }
    if (!organization) {
      return;
    }

    try {
      setDeleting(true);
      setError('');

      await deleteOrganizationMutation.mutateAsync(organization.id);

      router.push('/dashboard/admin/organisaties');
    } catch (err) {
      setError(
        `Er is een fout opgetreden bij het verwijderen van de organisatie: ${err instanceof Error ? err.message : 'Onbekende fout'}`,
      );
    } finally {
      setDeleting(false);
    }
  };

  const handleOrganizerRowClick = (organizer: Organizer) => {
    if (!organization) {
      return;
    }
    router.push(`/dashboard/admin/organisaties/${organization.id}/organisator/${organizer.id}`);
  };

  const handleNewOrganizerChange = (field: keyof OrganizerFormData, value: string) => {
    setNewOrganizer((prev) => ({ ...prev, [field]: value }));
  };

  if (loading) {
    return <LoadingScreen />;
  }

  if (!organization) {
    return <NotFoundScreen onBack={() => router.push('/dashboard/admin/organisaties')} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AdminHeader currentPage="organizations" />

      <PageContainer>
        <div className="mb-8 flex items-center justify-between">
          <PageTitle title={organization.company_name} subtitle="Organisatieprofiel" />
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
          <OrganizationGegevens
            organization={organization}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <Contactpersoon
            organization={organization}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <Facturatiegegevens
            organization={organization}
            isEditing={editing}
            onChange={handleInputChange}
          />
          <SubscriptionPlan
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

        <OrganizersTable
          organizers={organizers}
          organizerLimit={organizerLimit}
          showAddForm={showAddOrganizer}
          newOrganizer={newOrganizer}
          isSaving={isSaving}
          onToggleAddForm={() => setShowAddOrganizer(!showAddOrganizer)}
          onCancelAdd={() => setShowAddOrganizer(false)}
          onAdd={handleAddOrganizer}
          onRowClick={handleOrganizerRowClick}
          onNewOrganizerChange={handleNewOrganizerChange}
        />
      </PageContainer>

      {showDeleteModal && (
        <DeleteOrganizationModal
          company_name={organization.company_name}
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
            Organisatie heeft geen actief abonnement. Activeer het abonnement voor de organisatie,
            om de organisatie te kunnen activeren.
          </p>
        </div>
      </StandardModal>
    </div>
  );
}
