'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { isUnauthorizedFailure } from '@/lib/auth/session-guard';
import { queryKeys } from '@/lib/query-keys';
import { describeAccountCreationRefusal } from '@/lib/services/auth/account-creation-message';
import { supabase } from '@/lib/supabase/client';
import { formatDateNumeric } from '@/lib/utils/date-time';
import { mollieConnectReasonKey } from '@/lib/utils/mollie-connect-error-copy';
import {
  entityStatusKey,
  ORGANIZATION_LABEL_NAMESPACE,
  supportLevelKey,
} from '@/lib/utils/organization-labels';
import { resolvePlanId as resolvePlanIdFromIds } from '@/lib/utils/resolve-plan-id';
import { stripeConnectErrorKey } from '@/lib/utils/stripe-connect-copy';
import {
  type OrganizationEmailErrors,
  validateOrganizationEmails,
} from '@/lib/validations/organization-details';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import SectionTitle from '@/components/layout/SectionTitle';
import MobileOrganizersSection from '@/components/organizer/mobile-organizers/MobileOrganizersSection';
import MollieConnectSection from '@/components/organizer/MollieConnectSection';
import OrganizationLanguageSection from '@/components/organizer/OrganizationLanguageSection';
import OwnAppSignInNotice from '@/components/organizer/OwnAppSignInNotice';
import ResendActivationButton from '@/components/organizer/ResendActivationButton';
import StripeConnectSection from '@/components/organizer/StripeConnectSection';
import { SuccessToast } from '@/components/ui/SuccessToast';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useActiveOrganizerCount,
  useOrganization,
  useOrganizers,
  useUpdateOrganization,
} from '@/hooks/queries/useOrganizations';
import { useOrganizersAwaitingActivation } from '@/hooks/queries/useOrganizersAwaitingActivation';
import { useStripeConnectStatus } from '@/hooks/queries/useStripeConnectStatus';
import {
  useOrganizationSubscriptionByOrg,
  usePlan,
  usePlanLimitsViaApi,
} from '@/hooks/queries/useSubscriptions';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';
import { useSessionGuard } from '@/hooks/useSessionGuard';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { StripeConnectionState } from '@/lib/services/payment/online-payment-availability';
import type {
  Organization,
  OrganizationSubscriptionWithDetails,
  Organizer,
  SubscriptionPlan,
  UserWithOrganization,
} from '@/lib/types';

interface EditFormData {
  company_name?: string;
  address?: string;
  email?: string;
  postal_code?: string;
  phone?: string;
  city?: string;
  mobile?: string;
  status?: string;
  contact_first_name?: string;
  contact_last_name?: string;
  contact_mobile?: string;
  contact_email?: string;
  iban?: string;
  vat_number?: string;
  billing_email?: string;
  coc_number?: string;
  subscription_plan?: string;
}

interface NewOrganizerFormData {
  first_name: string;
  last_name: string;
  email: string;
  mobile: string;
  status: string;
}

interface OrganizerLimit {
  current: number;
  max: number | null;
}

const SAVE_TOAST_DURATION_MS = 3000;

interface CanAddApiResponse {
  canAdd: boolean;
  reason?: string;
}

function buildMappedFormData(editFormData: EditFormData) {
  return {
    company_name: editFormData.company_name,
    address: editFormData.address,
    email: editFormData.email,
    postal_code: editFormData.postal_code,
    phone: editFormData.phone,
    city: editFormData.city,
    mobile: editFormData.mobile,
    status: editFormData.status,
    contactFirstName: editFormData.contact_first_name,
    contactLastName: editFormData.contact_last_name,
    contactMobile: editFormData.contact_mobile,
    contactEmail: editFormData.contact_email,
    iban: editFormData.iban,
    vatNumber: editFormData.vat_number,
    billingEmail: editFormData.billing_email,
    cocNumber: editFormData.coc_number,
    subscription_plan: editFormData.subscription_plan,
  };
}

function resolveSubscriptionPlanName(
  subscriptionPlan: SubscriptionPlan | null,
  organization: Organization | null,
  translate: Translate,
): string {
  if (subscriptionPlan) {
    return subscriptionPlan.name;
  }
  if (organization?.subscription_plan) {
    return translate('plan.loading');
  }
  return translate('plan.none');
}

interface SubscriptionDateContext {
  subscriptionPlan: SubscriptionPlan | null;
  translate: Translate;
  locale: EnabledLocale;
}

function resolveSubscriptionDate(
  dateValue: string | null | undefined,
  context: SubscriptionDateContext,
): string {
  if (dateValue) {
    return formatDateNumeric(dateValue, undefined, context.locale) || '-';
  }
  if (context.subscriptionPlan) {
    return context.translate('plan.notAvailable');
  }
  return '-';
}

function resolveOrganizerStatusClass(status: string): string {
  if (status === 'active') {
    return 'bg-green-100 text-green-800';
  }
  if (status === 'inactive') {
    return 'bg-red-100 text-red-800';
  }
  return 'bg-yellow-100 text-yellow-800';
}

function checkIsAtOrganizerLimit(limit: OrganizerLimit | null): boolean {
  if (!limit || limit.max === null || limit.max === -1) {
    return false;
  }
  return limit.current >= limit.max;
}

// Card #587: one server call adds the organizer (login, users row, activation
// mail). The answer is the same whether or not the address had a login.
async function requestAddOrganizer(
  organizationId: string,
  organizer: NewOrganizerFormData,
  translate: Translate,
): Promise<void> {
  const response = await fetch('/api/organisatoren', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ organization_id: organizationId, ...organizer }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { code?: string; error?: string };
    throw new Error(
      describeAccountCreationRefusal(
        { status: response.status, body },
        translate('errors.addFailed'),
        translate('errors.rateLimited'),
      ),
    );
  }
}

function resolveErrorMessage(err: unknown, translate: Translate): string {
  if (err instanceof Error) {
    return err.message;
  }
  return translate('errors.addUnknown');
}

// --- Derived-state helpers (kept outside the component to stay out of its
// own complexity budget — see .claude/rules/clean-code.md) ---

function resolveOrganizationId(user: UserWithOrganization | null | undefined): string | null {
  return user?.organization_id ?? null;
}

function resolveOrganizationRecordId(organization: Organization | null | undefined): string | null {
  return organization?.id ?? null;
}

function resolvePlanId(
  organizationSubscription: OrganizationSubscriptionWithDetails | null | undefined,
  organization: Organization | null | undefined,
): string | null {
  return resolvePlanIdFromIds(organizationSubscription?.plan_id, organization?.subscription_plan);
}

interface LoadingStateParams {
  userPending: boolean;
  organizationId: string | null;
  organizationPending: boolean;
  organizersPending: boolean;
  organizerCountPending: boolean;
  planLimitsPending: boolean;
  subscriptionPending: boolean;
}

function computeLoadingState({
  userPending,
  organizationId,
  organizationPending,
  organizersPending,
  organizerCountPending,
  planLimitsPending,
  subscriptionPending,
}: LoadingStateParams): boolean {
  if (userPending) {
    return true;
  }
  const dataPending =
    !!organizationId &&
    (organizationPending ||
      organizersPending ||
      organizerCountPending ||
      planLimitsPending ||
      subscriptionPending);
  return dataPending;
}

function computeOrganizerLimit(
  activeOrganizerCount: number | undefined,
  planLimits: { maxOrganizers?: number } | null | undefined,
): OrganizerLimit | null {
  if (activeOrganizerCount === undefined) {
    return null;
  }
  return { current: activeOrganizerCount, max: planLimits?.maxOrganizers ?? -1 };
}

function shouldBlockOnPageError(
  pageError: string | null,
  organization: Organization | null | undefined,
): pageError is string {
  return !!pageError && !organization;
}

// --- Reusable editable field component ---

interface EditableFieldProps {
  label: string;
  isEditing: boolean;
  value: string;
  displayValue: string;
  inputType?: string;
  error?: string;
  onInputChange: (value: string) => void;
}

function EditableField({
  label,
  isEditing,
  value,
  displayValue,
  inputType = 'text',
  error,
  onInputChange,
}: EditableFieldProps) {
  const isDirectionless = inputType === 'email' || inputType === 'tel';
  return (
    <div>
      <p className="mb-1 font-bold text-gray-800">{label}</p>
      {isEditing ? (
        <input
          type={inputType}
          aria-label={label}
          dir={isDirectionless ? 'ltr' : undefined}
          value={value}
          onChange={(e) => onInputChange(e.target.value)}
          className="w-full border-b border-dashed border-yellow-400 bg-transparent pb-1 focus:border-yellow-500 focus:outline-none"
        />
      ) : (
        <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600" data-ph-mask>
          {isDirectionless ? <bdi>{displayValue}</bdi> : displayValue}
        </p>
      )}
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}

// --- Reusable section header with edit/save/cancel ---

interface EditableSectionHeaderProps {
  title: string;
  sectionKey: string;
  editingSection: string | null;
  saving: boolean;
  onEdit: (section: string) => void;
  onCancel: () => void;
  onSave: () => void;
}

function EditableSectionHeader({
  title,
  sectionKey,
  editingSection,
  saving,
  onEdit,
  onCancel,
  onSave,
}: EditableSectionHeaderProps) {
  const isEditing = editingSection === sectionKey;
  const translate = useTranslations('organization.page');
  const translateCommon = useTranslations('common');

  return (
    <div className="mb-6 flex items-center justify-between">
      <div className="flex items-center space-x-3">
        <SectionTitle title={title} />
        {!isEditing && (
          <button
            type="button"
            onClick={() => onEdit(sectionKey)}
            className="transition-opacity hover:opacity-80"
          >
            <Image src="/icons/Edit_icon.png" alt={translate('edit')} width={25} height={30} />
          </button>
        )}
      </div>
      {isEditing && (
        <div className="flex space-x-2">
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
            disabled={saving}
            className="rounded bg-yellow-400 px-4 py-2 text-sm text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
          >
            {saving ? translateCommon('status.saving') : translate('save')}
          </button>
        </div>
      )}
    </div>
  );
}

// --- Section components ---

interface EditableSectionProps {
  organization: Organization;
  editingSection: string | null;
  editFormData: EditFormData;
  saving: boolean;
  onEdit: (section: string) => void;
  onCancel: () => void;
  onSave: () => void;
  onInputChange: (field: string, value: string) => void;
  fieldErrors: OrganizationEmailErrors;
}

function OrganizationgegevensSection({
  organization,
  editingSection,
  editFormData,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  fieldErrors,
}: EditableSectionProps) {
  const isEditing = editingSection === 'organizationgegevens';
  const translate = useTranslations('organization.page');

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
      <EditableSectionHeader
        title={translate('sections.details')}
        sectionKey="organizationgegevens"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-6">
          <EditableField
            label={translate('fields.companyName')}
            isEditing={isEditing}
            value={editFormData.company_name || ''}
            displayValue={organization.company_name}
            onInputChange={(fieldValue) => onInputChange('company_name', fieldValue)}
          />
          <EditableField
            label={translate('fields.email')}
            isEditing={isEditing}
            value={editFormData.email || ''}
            displayValue={organization.email}
            inputType="email"
            error={fieldErrors.email}
            onInputChange={(fieldValue) => onInputChange('email', fieldValue)}
          />
          <EditableField
            label={translate('fields.phone')}
            isEditing={isEditing}
            value={editFormData.phone || ''}
            displayValue={organization.phone || '-'}
            inputType="tel"
            onInputChange={(fieldValue) => onInputChange('phone', fieldValue)}
          />
          <EditableField
            label={translate('fields.mobile')}
            isEditing={isEditing}
            value={editFormData.mobile || ''}
            displayValue={organization.mobile || '-'}
            inputType="tel"
            onInputChange={(fieldValue) => onInputChange('mobile', fieldValue)}
          />
        </div>
        <div className="space-y-6">
          <EditableField
            label={translate('fields.address')}
            isEditing={isEditing}
            value={editFormData.address || ''}
            displayValue={organization.address}
            onInputChange={(fieldValue) => onInputChange('address', fieldValue)}
          />
          <EditableField
            label={translate('fields.postalCode')}
            isEditing={isEditing}
            value={editFormData.postal_code || ''}
            displayValue={organization.postal_code}
            onInputChange={(fieldValue) => onInputChange('postal_code', fieldValue)}
          />
          <EditableField
            label={translate('fields.city')}
            isEditing={isEditing}
            value={editFormData.city || ''}
            displayValue={organization.city}
            onInputChange={(fieldValue) => onInputChange('city', fieldValue)}
          />
        </div>
      </div>
    </div>
  );
}

function ContactpersoonSection({
  organization,
  editingSection,
  editFormData,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  fieldErrors,
}: EditableSectionProps) {
  const isEditing = editingSection === 'contactpersoon';
  const translate = useTranslations('organization.page');

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
      <EditableSectionHeader
        title={translate('sections.contact')}
        sectionKey="contactpersoon"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-6">
          <EditableField
            label={translate('fields.firstName')}
            isEditing={isEditing}
            value={editFormData.contact_first_name || ''}
            displayValue={organization.contact_first_name}
            onInputChange={(fieldValue) => onInputChange('contact_first_name', fieldValue)}
          />
          <EditableField
            label={translate('fields.lastName')}
            isEditing={isEditing}
            value={editFormData.contact_last_name || ''}
            displayValue={organization.contact_last_name}
            onInputChange={(fieldValue) => onInputChange('contact_last_name', fieldValue)}
          />
          <EditableField
            label={translate('fields.mobile')}
            isEditing={isEditing}
            value={editFormData.contact_mobile || ''}
            displayValue={organization.contact_mobile || '-'}
            inputType="tel"
            onInputChange={(fieldValue) => onInputChange('contact_mobile', fieldValue)}
          />
        </div>
        <div className="space-y-6">
          <EditableField
            label={translate('fields.email')}
            isEditing={isEditing}
            value={editFormData.contact_email || ''}
            displayValue={organization.contact_email || '-'}
            inputType="email"
            error={fieldErrors.contact_email}
            onInputChange={(fieldValue) => onInputChange('contact_email', fieldValue)}
          />
        </div>
      </div>
    </div>
  );
}

function FacturatiegegevensSection({
  organization,
  editingSection,
  editFormData,
  saving,
  onEdit,
  onCancel,
  onSave,
  onInputChange,
  fieldErrors,
}: EditableSectionProps) {
  const isEditing = editingSection === 'facturatiegegevens';
  const translate = useTranslations('organization.page');

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
      <EditableSectionHeader
        title={translate('sections.billing')}
        sectionKey="facturatiegegevens"
        editingSection={editingSection}
        saving={saving}
        onEdit={onEdit}
        onCancel={onCancel}
        onSave={onSave}
      />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="space-y-6">
          <EditableField
            label={translate('fields.iban')}
            isEditing={isEditing}
            value={editFormData.iban || ''}
            displayValue={organization.iban || '-'}
            onInputChange={(fieldValue) => onInputChange('iban', fieldValue)}
          />
          <EditableField
            label={translate('fields.email')}
            isEditing={isEditing}
            value={editFormData.billing_email || ''}
            displayValue={organization.billing_email || '-'}
            inputType="email"
            error={fieldErrors.billing_email}
            onInputChange={(fieldValue) => onInputChange('billing_email', fieldValue)}
          />
        </div>
        <div className="space-y-6">
          <EditableField
            label={translate('fields.vatNumber')}
            isEditing={isEditing}
            value={editFormData.vat_number || ''}
            displayValue={organization.vat_number || '-'}
            onInputChange={(fieldValue) => onInputChange('vat_number', fieldValue)}
          />
          <EditableField
            label={translate('fields.cocNumber')}
            isEditing={isEditing}
            value={editFormData.coc_number || ''}
            displayValue={organization.coc_number || '-'}
            onInputChange={(fieldValue) => onInputChange('coc_number', fieldValue)}
          />
        </div>
      </div>
    </div>
  );
}

// --- Subscription plan details ---

interface PlanDetailsProps {
  subscriptionPlan: SubscriptionPlan;
}

function PlanDetails({ subscriptionPlan }: PlanDetailsProps) {
  const translate = useTranslations(ORGANIZATION_LABEL_NAMESPACE);
  const unlimited = translate('plan.unlimited');
  return (
    <div className="mt-8">
      <SectionTitle title={translate('sections.planDetails')} />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.maxOrganizers')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {subscriptionPlan.organizers === -1 ? unlimited : subscriptionPlan.organizers}
          </p>
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.maxTrips')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {subscriptionPlan.active_trips === -1 ? unlimited : subscriptionPlan.active_trips}
          </p>
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.emailSupport')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {translate(supportLevelKey(subscriptionPlan.email_support))}
          </p>
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.support247')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {subscriptionPlan.support_24_7 ? translate('plan.yes') : translate('plan.no')}
          </p>
        </div>
      </div>
    </div>
  );
}

// --- SubscriptionPlan section ---

interface SubscriptionPlanSectionProps {
  organization: Organization;
  subscriptionPlan: SubscriptionPlan | null | undefined;
  organizationSubscription: OrganizationSubscriptionWithDetails | null | undefined;
  stripeState: StripeConnectionState;
  stripeAuthorizing: boolean;
  stripeConnecting: boolean;
  onConnectStripe: () => void;
  onMollieChanged: () => void;
  mollieConnectError: string | null;
}

function SubscriptionPlanSection({
  organization,
  subscriptionPlan,
  organizationSubscription,
  stripeState,
  stripeAuthorizing,
  stripeConnecting,
  onConnectStripe,
  onMollieChanged,
  mollieConnectError,
}: SubscriptionPlanSectionProps) {
  const translate = useTranslations('organization.page');
  const locale = useAppLocale();
  const plan = subscriptionPlan ?? null;
  const subscription = organizationSubscription ?? null;
  const dateContext = { subscriptionPlan: plan, translate, locale };

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-8 shadow">
      <SectionTitle title={translate('sections.subscription')} className="mb-6" />

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.current')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {resolveSubscriptionPlanName(plan, organization, translate)}
          </p>
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.startDate')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {resolveSubscriptionDate(subscription?.start_date, dateContext)}
          </p>
        </div>
        <div>
          <p className="mb-1 font-bold text-gray-800">{translate('plan.endDate')}</p>
          <p className="border-b border-dashed border-yellow-400 pb-1 text-gray-600">
            {resolveSubscriptionDate(subscription?.end_date, dateContext)}
          </p>
        </div>
      </div>

      {plan && <PlanDetails subscriptionPlan={plan} />}

      <div className="mt-8 border-t border-gray-200 pt-8">
        {organization.payment_processor === 'mollie' ? (
          <>
            <SectionTitle title="Mollie" />
            <MollieConnectSection
              organization={organization}
              accessTokenProvider={getSessionToken}
              onChanged={onMollieChanged}
              connectError={mollieConnectError}
            />
          </>
        ) : (
          <>
            <SectionTitle title="Stripe Connect" />
            <StripeConnectSection
              state={stripeState}
              stripeAuthorizing={stripeAuthorizing}
              stripeConnecting={stripeConnecting}
              onConnectStripe={onConnectStripe}
            />
          </>
        )}
      </div>

      <div className="mt-6">
        <div className="text-base text-yellow-700">{translate('plan.change')}</div>
      </div>
    </div>
  );
}

// --- Add organizer form ---

interface AddOrganizerFormProps {
  newOrganizerData: NewOrganizerFormData;
  addingOrganizer: boolean;
  onInputChange: (field: string, value: string) => void;
  onCancel: () => void;
  onSubmit: () => void;
}

function AddOrganizerForm({
  newOrganizerData,
  addingOrganizer,
  onInputChange,
  onCancel,
  onSubmit,
}: AddOrganizerFormProps) {
  const translate = useTranslations('organization.page');
  return (
    <div className="mb-6 rounded-lg bg-gray-50 p-4">
      <h3 className="text-md mb-4 font-medium text-gray-800">{translate('organizers.addTitle')}</h3>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
        <input
          type="text"
          placeholder={translate('fields.firstName')}
          value={newOrganizerData.first_name}
          onChange={(e) => onInputChange('first_name', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="text"
          placeholder={translate('fields.lastName')}
          value={newOrganizerData.last_name}
          onChange={(e) => onInputChange('last_name', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="email"
          placeholder={translate('organizers.emailPlaceholder')}
          dir="ltr"
          value={newOrganizerData.email}
          onChange={(e) => onInputChange('email', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <input
          type="tel"
          placeholder={translate('fields.mobile')}
          dir="ltr"
          value={newOrganizerData.mobile}
          onChange={(e) => onInputChange('mobile', e.target.value)}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        />
        <select
          value={newOrganizerData.status}
          onChange={(e) => onInputChange('status', e.target.value)}
          aria-label={translate('organizers.statusLabel')}
          className="rounded-md border border-gray-300 px-3 py-2 focus:ring-2 focus:ring-yellow-400 focus:outline-none"
        >
          <option value="active">{translate('organizers.statusActive')}</option>
          <option value="inactive">{translate('organizers.statusInactive')}</option>
          <option value="pending">{translate('organizers.statusPending')}</option>
        </select>
      </div>
      <div className="mt-4 flex justify-end space-x-2 rtl:space-x-reverse">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50"
        >
          {translate('organizers.cancel')}
        </button>
        <button
          type="button"
          onClick={onSubmit}
          disabled={
            addingOrganizer ||
            !newOrganizerData.first_name ||
            !newOrganizerData.last_name ||
            !newOrganizerData.email
          }
          className="rounded-md bg-yellow-400 px-4 py-2 text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {addingOrganizer ? translate('organizers.adding') : translate('organizers.add')}
        </button>
      </div>
    </div>
  );
}

// --- Organizers section ---

function ActiveOrganizerCount({ limit }: { limit: OrganizerLimit }) {
  const translate = useTranslations('organization.page.organizers');
  const text =
    limit.max === -1
      ? translate('activeCountUnlimited', { current: limit.current })
      : translate('activeCount', { current: limit.current, max: limit.max ?? 0 });
  return <p className="mt-1 text-sm text-gray-600">{text}</p>;
}

interface OrganizersSectionProps {
  organizationId: string | null;
  organizers: Organizer[];
  organizerLimit: OrganizerLimit | null;
  isAtOrganizerLimit: boolean;
  showAddOrganizer: boolean;
  newOrganizerData: NewOrganizerFormData;
  addingOrganizer: boolean;
  pageError: string | null;
  awaitingActivationIds: string[];
  onToggleAdd: () => void;
  onAddInputChange: (field: string, value: string) => void;
  onAddSubmit: () => void;
  onEditOrganizer: (id: string) => void;
}

function OrganizersSection({
  organizationId,
  organizers,
  organizerLimit,
  isAtOrganizerLimit,
  showAddOrganizer,
  newOrganizerData,
  addingOrganizer,
  pageError,
  awaitingActivationIds,
  onToggleAdd,
  onAddInputChange,
  onAddSubmit,
  onEditOrganizer,
}: OrganizersSectionProps) {
  const translate = useTranslations(ORGANIZATION_LABEL_NAMESPACE);
  const columns: Column<Organizer>[] = [
    { header: translate('fields.firstName'), accessor: 'first_name' },
    { header: translate('fields.lastName'), accessor: 'last_name' },
    {
      header: translate('fields.email'),
      render: (organizer) => <bdi>{organizer.email}</bdi>,
    },
    {
      header: translate('fields.mobile'),
      render: (organizer) => <bdi>{organizer.mobile || '-'}</bdi>,
    },
    {
      header: translate('organizers.status'),
      render: (organizer) => (
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-base font-medium ${resolveOrganizerStatusClass(organizer.status)}`}
        >
          {translate(entityStatusKey(organizer.status))}
        </span>
      ),
    },
    {
      header: translate('organizers.activation'),
      render: (organizer) =>
        awaitingActivationIds.includes(organizer.id) ? (
          <ResendActivationButton email={organizer.email} firstName={organizer.first_name} />
        ) : (
          '-'
        ),
    },
  ];

  return (
    <div className="mt-8 rounded-lg border border-gray-200 bg-white p-6 shadow-sm">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <SectionTitle title={translate('sections.organizers')} />
          {organizerLimit && <ActiveOrganizerCount limit={organizerLimit} />}
        </div>
        <button
          type="button"
          onClick={onToggleAdd}
          disabled={isAtOrganizerLimit}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {translate('organizers.add')}
        </button>
      </div>
      {isAtOrganizerLimit && organizerLimit && organizerLimit.max !== -1 && (
        <p className="-mt-2 mb-4 text-sm text-gray-600" data-testid="organizer-limit-reason">
          {translate('organizers.limitReached', { max: organizerLimit.max ?? 0 })}
        </p>
      )}

      <OwnAppSignInNotice organizationId={organizationId} className="mb-4" />

      {showAddOrganizer && (
        <AddOrganizerForm
          newOrganizerData={newOrganizerData}
          addingOrganizer={addingOrganizer}
          onInputChange={onAddInputChange}
          onCancel={onToggleAdd}
          onSubmit={onAddSubmit}
        />
      )}

      {pageError && (
        <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-4">
          <div className="text-red-700">{pageError}</div>
        </div>
      )}

      {organizers.length > 0 ? (
        <DashboardTable
          maskRows
          columns={columns}
          data={organizers}
          onRowClick={(organizer) => onEditOrganizer(organizer.id)}
        />
      ) : (
        <div className="py-8 text-center text-gray-500">{translate('organizers.empty')}</div>
      )}
    </div>
  );
}

// --- Loading / error / empty states ---

function LoadingSkeleton() {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="mijn-organization" />
      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="space-y-6">
              {[1, 2, 3, 4, 5].map((index) => (
                <div key={index} className="rounded-lg bg-white p-6 shadow">
                  <div className="mb-4 h-6 w-1/3 rounded bg-gray-200"></div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                      <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                    </div>
                    <div className="space-y-2">
                      <div className="h-4 w-1/4 rounded bg-gray-200"></div>
                      <div className="h-4 w-3/4 rounded bg-gray-200"></div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function PageErrorState({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="mijn-organization" />
      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <div className="rounded-md border border-red-200 bg-red-50 p-4">
            <div className="text-red-700">{message}</div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

function NoOrganizationState() {
  const translate = useTranslations('organization.page');
  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="mijn-organization" />
      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <div className="rounded-md border border-yellow-200 bg-yellow-50 p-4">
            <div className="text-yellow-700">{translate('noOrganization')}</div>
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

// --- Stripe helpers ---

async function getSessionToken(): Promise<string | null> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.access_token ?? null;
}

async function fetchStripeOnboardUrl(
  accessToken: string,
  organizationId: string,
  failedMessage: string,
): Promise<string | null> {
  const response = await fetch('/api/organizer/stripe-connect/onboard-url', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      'X-Organization-Id': organizationId,
    },
  });

  const contentType = response.headers.get('content-type');
  if (!contentType?.includes('application/json')) {
    await response.text();
    throw new Error(`Server error (${response.status}): ${response.statusText}.`);
  }

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({ error: 'Unknown error' }))) as {
      error?: string;
    };
    throw new Error(errorData.error ?? failedMessage);
  }

  const data = (await response.json()) as { url?: string };
  return data.url ?? null;
}

// --- Main content component ---

function MijnOrganizationPageContent() {
  const translate = useTranslations('organization');
  const translatePage = useTranslations('organization.page');
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const { data: user, isPending: userPending } = useCurrentUser();
  const organizationId = resolveOrganizationId(user);

  const { data: organization, isPending: organizationPending } = useOrganization(organizationId);
  const organizationRecordId = resolveOrganizationRecordId(organization);
  const { data: organizationSubscription, isPending: subscriptionPending } =
    useOrganizationSubscriptionByOrg(organizationId);
  const planId = resolvePlanId(organizationSubscription, organization);
  const { data: subscriptionPlan } = usePlan(planId);
  const { data: organizers = [], isPending: organizersPending } = useOrganizers(organizationId);
  const { data: activeOrganizerCount, isPending: organizerCountPending } =
    useActiveOrganizerCount(organizationId);
  const { data: planLimits, isPending: planLimitsPending } = usePlanLimitsViaApi(organizationId);

  const updateOrganizationMutation = useUpdateOrganization();

  const loading = computeLoadingState({
    userPending,
    organizationId,
    organizationPending,
    organizersPending,
    organizerCountPending,
    planLimitsPending,
    subscriptionPending,
  });

  const organizerLimit = computeOrganizerLimit(activeOrganizerCount, planLimits);

  const [pageError, setPageError] = useState<string | null>(null);

  const stripeState = useStripeConnectStatus(organization);
  const { data: awaitingActivationIds = [] } = useOrganizersAwaitingActivation(organizationId);
  const [mollieConnectError, setMollieConnectError] = useState<string | null>(null);
  const [stripeConnecting, setStripeConnecting] = useState(false);
  const [stripeAuthorizing, setStripeAuthorizing] = useState(false);

  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editFormData, setEditFormData] = useState<EditFormData>({});
  const [fieldErrors, setFieldErrors] = useState<OrganizationEmailErrors>({});
  const saving = updateOrganizationMutation.isPending;

  const [showAddOrganizer, setShowAddOrganizer] = useState(false);
  const [newOrganizerData, setNewOrganizerData] = useState<NewOrganizerFormData>({
    first_name: '',
    last_name: '',
    email: '',
    mobile: '',
    status: 'active',
  });
  const [addingOrganizer, setAddingOrganizer] = useState(false);

  useDashboardGuard();
  const sessionGuard = useSessionGuard({
    values: { editingSection, editFormData },
    restore: (draft) => {
      setEditingSection(draft.editingSection);
      setEditFormData(draft.editFormData);
    },
    isDirty: editingSection !== null,
  });

  const handleStripeOAuthCode = useCallback(
    async (code: string) => {
      setStripeAuthorizing(true);
      try {
        const accessToken = await getSessionToken();
        if (!accessToken) {
          setPageError(translatePage('errors.notSignedIn'));
          setStripeAuthorizing(false);
          return;
        }

        const state = searchParams.get('state');
        const response = await fetch('/api/organizer/stripe-connect/authorize', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            ...(organizationRecordId ? { 'X-Organization-Id': organizationRecordId } : {}),
          },
          body: JSON.stringify({ code, state: state ?? organizationRecordId }),
        });

        if (!response.ok) {
          const errorData = (await response.json()) as { error?: string };
          setPageError(errorData.error ?? translatePage('errors.stripeLinkFailed'));
          setStripeAuthorizing(false);
          return;
        }

        if (organizationRecordId) {
          await queryClient.invalidateQueries({
            queryKey: queryKeys.organizations.detail(organizationRecordId),
          });
        }
        router.replace('/dashboard/organisator/mijn-organisatie');
      } catch {
        setPageError(translatePage('errors.stripeLinkError'));
      } finally {
        setStripeAuthorizing(false);
      }
    },
    [searchParams, organizationRecordId, router, queryClient, translatePage],
  );

  useEffect(() => {
    const handleStripeCallback = async () => {
      const stripeConnect = searchParams.get('stripe_connect');
      const stripeError = searchParams.get('stripe_error');
      const code = searchParams.get('code');

      if (stripeError) {
        setPageError(translate(stripeConnectErrorKey(stripeError)));
        router.replace('/dashboard/organisator/mijn-organisatie');
        return;
      }

      if (stripeConnect === 'success') {
        setStripeAuthorizing(true);
        try {
          await queryClient.invalidateQueries({ queryKey: ['stripe-connect'] });
          if (organizationRecordId) {
            await queryClient.invalidateQueries({
              queryKey: queryKeys.organizations.detail(organizationRecordId),
            });
          }
          router.replace('/dashboard/organisator/mijn-organisatie');
        } catch {
          setPageError(translatePage('errors.stripeStatusError'));
        } finally {
          setStripeAuthorizing(false);
        }
      }

      if (code) {
        await handleStripeOAuthCode(code);
      }
    };

    handleStripeCallback();
  }, [
    searchParams,
    organizationRecordId,
    router,
    handleStripeOAuthCode,
    queryClient,
    translate,
    translatePage,
  ]);

  const invalidateOrganization = useCallback(async () => {
    if (organizationRecordId) {
      await queryClient.invalidateQueries({
        queryKey: queryKeys.organizations.detail(organizationRecordId),
      });
    }
  }, [organizationRecordId, queryClient]);

  // The Mollie callback route sends the organiser back with ?mollie=connected
  // or ?mollie=error&reason=<code>; strip the query once handled.
  useEffect(() => {
    const mollieResult = searchParams.get('mollie');
    if (!mollieResult) {
      return;
    }
    if (mollieResult === 'connected') {
      setMollieConnectError(null);
      void invalidateOrganization();
    } else if (mollieResult === 'error') {
      setMollieConnectError(translate(mollieConnectReasonKey(searchParams.get('reason'))));
    }
    router.replace('/dashboard/organisator/mijn-organisatie');
  }, [searchParams, router, invalidateOrganization, translate]);

  const handleConnectStripe = async () => {
    if (!user?.organization_id) {
      setPageError(translatePage('errors.noOrganization'));
      return;
    }

    setStripeConnecting(true);
    try {
      const accessToken = await getSessionToken();
      if (!accessToken) {
        setPageError(translatePage('errors.notSignedIn'));
        setStripeConnecting(false);
        return;
      }

      const url = await fetchStripeOnboardUrl(
        accessToken,
        user.organization_id,
        translatePage('errors.stripeOnboardUrl'),
      );
      if (url) {
        window.location.href = url;
      } else {
        setPageError(translatePage('errors.noStripeUrl'));
        setStripeConnecting(false);
      }
    } catch (err: unknown) {
      setPageError(err instanceof Error ? err.message : translatePage('errors.stripeConnectError'));
      setStripeConnecting(false);
    }
  };

  const handleEditSection = (section: string) => {
    setEditingSection(section);
    if (organization) {
      setEditFormData({ ...organization } as EditFormData);
    }
  };

  const handleCancelEdit = () => {
    setEditingSection(null);
    setEditFormData({});
    setFieldErrors({});
  };

  const handleInputChange = (field: string, value: string) => {
    setEditFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleSaveSection = async () => {
    if (!organization) {
      return;
    }
    const validationErrors = validateOrganizationEmails(editFormData);
    setFieldErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }
    if (!(await sessionGuard.ensureSession())) {
      return;
    }
    try {
      const mappedFormData = buildMappedFormData(editFormData);
      await updateOrganizationMutation.mutateAsync({
        organizationId: organization.id,
        formData: mappedFormData,
      });
      setEditingSection(null);
      setEditFormData({});
      toast.custom(() => <SuccessToast message={translate('detailsSaved')} />, {
        duration: SAVE_TOAST_DURATION_MS,
      });
    } catch (err: unknown) {
      if (isUnauthorizedFailure(err)) {
        sessionGuard.handleSessionExpired();
        return;
      }
      setPageError(translatePage('errors.saveFailed'));
    }
  };

  const checkCanAddOrganizer = async (organizationId: string, accessToken: string) => {
    const response = await fetch(`/api/organisatoren/can-add?organization_id=${organizationId}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      const errorData = (await response.json()) as { error?: string };
      throw new Error(errorData.error ?? translatePage('errors.limitCheck'));
    }

    return (await response.json()) as CanAddApiResponse;
  };

  const handleAddOrganizer = async () => {
    if (!organization || !user?.organization_id) {
      return;
    }

    setAddingOrganizer(true);
    try {
      const accessToken = await getSessionToken();
      if (!accessToken) {
        setPageError(translatePage('errors.notSignedIn'));
        return;
      }

      const canAdd = await checkCanAddOrganizer(user.organization_id, accessToken);
      if (!canAdd.canAdd) {
        setPageError(canAdd.reason ?? translatePage('errors.limitReached'));
        return;
      }

      await requestAddOrganizer(user.organization_id, newOrganizerData, translatePage);
      void queryClient.invalidateQueries({ queryKey: ['organizers', 'awaiting-activation'] });

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.organizers.byOrganization(user.organization_id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.organizations.detail(user.organization_id),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.plans.limits(user.organization_id) }),
      ]);

      setNewOrganizerData({
        first_name: '',
        last_name: '',
        email: '',
        mobile: '',
        status: 'active',
      });
      setShowAddOrganizer(false);
    } catch (err: unknown) {
      setPageError(resolveErrorMessage(err, translatePage));
    } finally {
      setAddingOrganizer(false);
    }
  };

  const handleNewOrganizerInputChange = (field: string, value: string) => {
    setNewOrganizerData((prev) => ({ ...prev, [field]: value }));
  };

  const isAtOrganizerLimit = checkIsAtOrganizerLimit(organizerLimit);

  if (loading) {
    return <LoadingSkeleton />;
  }

  if (shouldBlockOnPageError(pageError, organization)) {
    return <PageErrorState message={pageError} />;
  }

  if (!organization) {
    return <NoOrganizationState />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="mijn-organization" />

      <PageContainer className="py-6">
        <div className="px-4 py-6 sm:px-0">
          <PageTitle title={organization.company_name} />

          <div className="space-y-8">
            <OrganizationgegevensSection
              organization={organization}
              editingSection={editingSection}
              editFormData={editFormData}
              saving={saving}
              onEdit={handleEditSection}
              onCancel={handleCancelEdit}
              onSave={handleSaveSection}
              onInputChange={handleInputChange}
              fieldErrors={fieldErrors}
            />

            <ContactpersoonSection
              organization={organization}
              editingSection={editingSection}
              editFormData={editFormData}
              saving={saving}
              onEdit={handleEditSection}
              onCancel={handleCancelEdit}
              onSave={handleSaveSection}
              onInputChange={handleInputChange}
              fieldErrors={fieldErrors}
            />

            <FacturatiegegevensSection
              organization={organization}
              editingSection={editingSection}
              editFormData={editFormData}
              saving={saving}
              onEdit={handleEditSection}
              onCancel={handleCancelEdit}
              onSave={handleSaveSection}
              onInputChange={handleInputChange}
              fieldErrors={fieldErrors}
            />

            <OrganizationLanguageSection
              key={organization.default_locale ?? ''}
              organizationId={organization.id}
              defaultLocale={organization.default_locale}
            />

            <SubscriptionPlanSection
              organization={organization}
              subscriptionPlan={subscriptionPlan}
              organizationSubscription={organizationSubscription}
              stripeState={stripeState}
              stripeAuthorizing={stripeAuthorizing}
              stripeConnecting={stripeConnecting}
              onConnectStripe={handleConnectStripe}
              onMollieChanged={() => void invalidateOrganization()}
              mollieConnectError={mollieConnectError}
            />

            <OrganizersSection
              organizationId={organizationId}
              organizers={organizers}
              organizerLimit={organizerLimit}
              isAtOrganizerLimit={isAtOrganizerLimit}
              showAddOrganizer={showAddOrganizer}
              newOrganizerData={newOrganizerData}
              addingOrganizer={addingOrganizer}
              pageError={pageError}
              awaitingActivationIds={awaitingActivationIds}
              onToggleAdd={() => setShowAddOrganizer(!showAddOrganizer)}
              onAddInputChange={handleNewOrganizerInputChange}
              onAddSubmit={handleAddOrganizer}
              onEditOrganizer={(id) => router.push(`/dashboard/organisator/organisatoren/${id}`)}
            />

            {organizationId && <MobileOrganizersSection organizationId={organizationId} />}
          </div>
        </div>
      </PageContainer>
    </div>
  );
}

export default function MijnOrganizationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gray-50">
          <OrganizerHeader currentPage="mijn-organization" />
          <PageContainer>
            <div className="animate-pulse">
              <div className="mb-6 h-8 w-48 rounded bg-gray-200"></div>
              <div className="rounded-lg bg-white p-6 shadow">
                <div className="h-64 rounded bg-gray-200"></div>
              </div>
            </div>
          </PageContainer>
        </div>
      }
    >
      <MijnOrganizationPageContent />
    </Suspense>
  );
}
