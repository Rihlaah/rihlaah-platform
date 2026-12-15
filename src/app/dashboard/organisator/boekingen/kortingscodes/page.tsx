'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { toast } from 'sonner';

import {
  buildDiscountStatusBadge,
  type DiscountStatusBadge,
  formatDiscountCodeDate,
} from '@/lib/helpers/discount-code-display';
import { formatCurrency } from '@/lib/i18n/format';
import DashboardTable, { type Column } from '@/components/dashboard/DashboardTable';
import DiscountCodeModal from '@/components/DiscountCodeModal';
import OrganizerHeader from '@/components/layout/OrganizerHeader';
import PageContainer from '@/components/layout/PageContainer';
import PageTitle from '@/components/layout/PageTitle';
import { useCurrentUser } from '@/hooks/queries/useCurrentUser';
import {
  useDeleteDiscountCode,
  useDiscountCodes,
  useUpsertDiscountCode,
} from '@/hooks/queries/useDiscountCodes';
import { useTripSummaries } from '@/hooks/queries/useTrips';
import { useAppLocale } from '@/hooks/useAppLocale';
import { useDashboardGuard } from '@/hooks/useDashboardGuard';

import type { EnabledLocale } from '@/lib/i18n/locale-registry';
import type { Translate } from '@/lib/i18n/translate';
import type { DiscountCodeFormData, DiscountCodeWithTrips, Trip } from '@/lib/types';

interface DiscountText {
  translate: Translate;
  locale: EnabledLocale;
}

function formatDiscount(code: DiscountCodeWithTrips, { translate, locale }: DiscountText): string {
  if (code.discount_type === 'fixed') {
    const amount = formatCurrency(code.value, locale);
    return translate(code.discount_scope === 'per_pax' ? 'perPerson' : 'inTotal', { amount });
  }
  return `${code.value}%`;
}

function TripsCell({ code, text }: { code: DiscountCodeWithTrips; text: DiscountText }) {
  if (code.applies_to_all_trips) {
    return <span className="truncate text-gray-600">{text.translate('allTrips')}</span>;
  }
  if (code.trips && code.trips.length > 0) {
    return (
      <span className="truncate text-gray-600">
        {text.translate('tripCount', { count: code.trips.length })}
      </span>
    );
  }
  return <span className="truncate text-gray-400">-</span>;
}

function usageText(code: DiscountCodeWithTrips, translate: Translate): string {
  return code.max_uses === null
    ? translate('used', { count: code.used_count })
    : translate('usedMax', { count: code.used_count, max: code.max_uses });
}

function calculateTotalSaved(code: DiscountCodeWithTrips): number | null {
  if (code.discount_type === 'fixed') {
    return code.used_count * code.value;
  }
  if (code.discount_type === 'percentage') {
    return code.total_discount_amount ?? null;
  }
  return null;
}

function buildColumns(
  getStatusBadge: (code: DiscountCodeWithTrips) => DiscountStatusBadge,
  text: DiscountText,
): Column<DiscountCodeWithTrips>[] {
  const { translate, locale } = text;
  return [
    {
      header: translate('column.code'),
      render: (code) => <span className="font-medium">{code.code}</span>,
    },
    {
      header: translate('column.trips'),
      render: (code) => <TripsCell code={code} text={text} />,
      className: 'max-w-[200px]',
    },
    {
      header: translate('column.discount'),
      render: (code) => formatDiscount(code, text),
    },
    {
      header: translate('column.usage'),
      render: (code) => usageText(code, translate),
      className: 'whitespace-normal min-w-[140px]',
    },
    {
      header: translate('column.saved'),
      render: (code) => {
        const totalSaved = calculateTotalSaved(code);
        return totalSaved !== null ? (
          <bdi>{formatCurrency(totalSaved, locale)}</bdi>
        ) : (
          <span className="text-gray-400">-</span>
        );
      },
    },
    {
      header: translate('column.status'),
      render: (code) => {
        const status = getStatusBadge(code);
        return (
          <span
            className={`inline-flex rounded-full px-2 py-1 text-base font-semibold ${status.color}`}
          >
            {status.label}
          </span>
        );
      },
    },
    {
      header: translate('column.validity'),
      render: (code) => {
        if (code.starts_at || code.expires_at) {
          return (
            <bdi>
              {formatDiscountCodeDate(code.starts_at, locale)} -{' '}
              {formatDiscountCodeDate(code.expires_at, locale)}
            </bdi>
          );
        }
        return <span className="text-gray-400">{translate('unlimited')}</span>;
      },
    },
  ];
}

interface EmptyCodesMessageProps {
  filteredCount: number;
  totalCount: number;
  isLoading: boolean;
  searchTerm: string;
}

function EmptyCodesMessage({
  filteredCount,
  totalCount,
  isLoading,
  searchTerm,
}: EmptyCodesMessageProps) {
  const translate = useTranslations('bookings.discounts');
  if (filteredCount > 0 || isLoading) {
    return null;
  }
  if (searchTerm.trim()) {
    return (
      <div className="py-12 text-center">
        <p className="text-base text-gray-500">{translate('emptySearch', { term: searchTerm })}</p>
      </div>
    );
  }
  if (totalCount === 0) {
    return (
      <div className="py-12 text-center">
        <p className="text-base text-gray-500">{translate('empty')}</p>
      </div>
    );
  }
  return null;
}

interface LoadingParams {
  userPending: boolean;
  organizationId: string | undefined;
  discountCodesPending: boolean;
  tripsPending: boolean;
}

function computeIsLoading({
  userPending,
  organizationId,
  discountCodesPending,
  tripsPending,
}: LoadingParams): boolean {
  if (userPending) {
    return true;
  }
  return !!organizationId && (discountCodesPending || tripsPending);
}

function resolvePageError(
  discountCodesError: string | undefined,
  tripsError: string | undefined,
  saveError: string | null,
): string | null {
  return discountCodesError ?? tripsError ?? saveError;
}

function shouldShowFullPageError(pageError: string | null, discountCodeCount: number): boolean {
  return !!pageError && discountCodeCount === 0;
}

function ErrorBanner({ message }: { message: string | null }) {
  if (!message) {
    return null;
  }
  return (
    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-red-800">{message}</p>
    </div>
  );
}

function filterCodesBySearch(
  codes: DiscountCodeWithTrips[],
  searchTerm: string,
): DiscountCodeWithTrips[] {
  const trimmed = searchTerm.trim().toLowerCase();
  if (!trimmed) {
    return codes;
  }
  return codes.filter((code) => code.code.toLowerCase().includes(trimmed));
}

interface SubmitDiscountCodeSaveParams {
  formData: DiscountCodeFormData;
  organizationId: string | undefined;
  codeId: string | undefined;
  upsertMutation: ReturnType<typeof useUpsertDiscountCode>;
  onSuccess: () => void;
  onError: (message: string) => void;
  fallbackError: string;
}

async function submitDiscountCodeSave({
  formData,
  organizationId,
  codeId,
  upsertMutation,
  onSuccess,
  onError,
  fallbackError,
}: SubmitDiscountCodeSaveParams): Promise<void> {
  if (!organizationId) {
    return;
  }
  try {
    await upsertMutation.mutateAsync({ data: formData, organizationId, codeId });
    onSuccess();
  } catch (err: unknown) {
    onError(err instanceof Error ? err.message : fallbackError);
  }
}

interface SubmitDiscountCodeDeleteParams {
  codeId: string;
  organizationId: string | undefined;
  deleteMutation: ReturnType<typeof useDeleteDiscountCode>;
  onSuccess: () => void;
  successMessage: string;
}

async function submitDiscountCodeDelete({
  codeId,
  organizationId,
  deleteMutation,
  onSuccess,
  successMessage,
}: SubmitDiscountCodeDeleteParams): Promise<void> {
  if (!organizationId) {
    return;
  }
  // Errors propagate to the delete confirmation dialog, which shows them inline.
  await deleteMutation.mutateAsync({ codeId, organizationId });
  toast.success(successMessage);
  onSuccess();
}

// --- Derived-state helpers (kept outside the component to stay out of its
// own complexity budget — see .claude/rules/clean-code.md) ---

function resolveOrganizationId(
  user: { organization_id?: string } | null | undefined,
): string | undefined {
  return user?.organization_id;
}

function resolveRequiredOrganizationId(organizationId: string | undefined): string {
  return organizationId ?? '';
}

interface QueryDerivedState {
  discountCodesError: string | undefined;
  tripsError: string | undefined;
  discountCodes: DiscountCodeWithTrips[];
  trips: Trip[];
}

function deriveQueryState(
  discountCodesQuery: ReturnType<typeof useDiscountCodes>,
  tripsQuery: ReturnType<typeof useTripSummaries>,
): QueryDerivedState {
  return {
    discountCodesError: discountCodesQuery.error?.message,
    tripsError: tripsQuery.error?.message,
    discountCodes: discountCodesQuery.data ?? [],
    trips: tripsQuery.data ?? [],
  };
}

interface DiscountCodeModalContainerProps {
  showModal: boolean;
  onClose: () => void;
  onSave: (formData: DiscountCodeFormData) => Promise<void>;
  onDelete: (codeId: string) => Promise<void>;
  editingCode: DiscountCodeWithTrips | null;
  trips: Trip[];
  saving: boolean;
  organizationId: string | undefined;
}

function DiscountCodeModalContainer({
  showModal,
  onClose,
  onSave,
  onDelete,
  editingCode,
  trips,
  saving,
  organizationId,
}: DiscountCodeModalContainerProps) {
  if (!showModal) {
    return null;
  }
  return (
    <DiscountCodeModal
      isOpen={showModal}
      onClose={onClose}
      onSave={onSave}
      onDelete={onDelete}
      editingCode={editingCode}
      trips={trips}
      saving={saving}
      organizationId={organizationId}
    />
  );
}

export default function KortingscodesPage() {
  const translate = useTranslations('bookings.discounts');
  const locale = useAppLocale();
  const { data: user, isPending: userPending } = useCurrentUser();
  const organizationId = resolveOrganizationId(user);
  const discountCodesQuery = useDiscountCodes(organizationId);
  const tripsQuery = useTripSummaries(resolveRequiredOrganizationId(organizationId));
  const upsertMutation = useUpsertDiscountCode();
  const deleteMutation = useDeleteDiscountCode();

  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingCode, setEditingCode] = useState<DiscountCodeWithTrips | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useDashboardGuard();

  const { discountCodesError, tripsError, discountCodes, trips } = deriveQueryState(
    discountCodesQuery,
    tripsQuery,
  );
  const loading = computeIsLoading({
    userPending,
    organizationId,
    discountCodesPending: discountCodesQuery.isPending,
    tripsPending: tripsQuery.isPending,
  });
  const pageError = resolvePageError(discountCodesError, tripsError, saveError);
  const saving = upsertMutation.isPending;

  const handleRowClick = (code: DiscountCodeWithTrips) => {
    setEditingCode(code);
    setShowModal(true);
  };

  const handleNewCode = () => {
    setEditingCode(null);
    setShowModal(true);
  };

  const handleModalClose = () => {
    setShowModal(false);
    setEditingCode(null);
  };

  const handleSave = (formData: DiscountCodeFormData) =>
    submitDiscountCodeSave({
      formData,
      organizationId,
      codeId: editingCode?.id,
      upsertMutation,
      onSuccess: () => {
        setSaveError(null);
        handleModalClose();
      },
      onError: setSaveError,
      fallbackError: translate('saveFailed'),
    });

  const handleDelete = (codeId: string) =>
    submitDiscountCodeDelete({
      codeId,
      organizationId,
      deleteMutation,
      onSuccess: handleModalClose,
      successMessage: translate('deleted'),
    });

  const getStatusBadge = (code: DiscountCodeWithTrips): DiscountStatusBadge => {
    return buildDiscountStatusBadge(code, new Date(), translate);
  };

  const filteredCodes = filterCodesBySearch(discountCodes, searchTerm);

  const columns = buildColumns(getStatusBadge, { translate, locale });

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen" />
        <PageContainer>
          <div className="animate-pulse">
            <div className="mb-6 h-8 w-1/4 rounded bg-gray-200"></div>
            <div className="mb-6 h-10 w-1/3 rounded bg-gray-200"></div>
            <div className="rounded-lg bg-white shadow">
              <div className="h-12 rounded-t-lg bg-gray-200"></div>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 border-b border-gray-200 bg-gray-100"></div>
              ))}
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  if (shouldShowFullPageError(pageError, discountCodes.length)) {
    return (
      <div className="min-h-screen bg-gray-50">
        <OrganizerHeader currentPage="boekingen" />
        <PageContainer>
          <div className="rounded-lg border border-red-200 bg-red-50 p-4">
            <p className="text-red-800">{pageError}</p>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OrganizerHeader currentPage="boekingen-kortingscodes" />

      <PageContainer>
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <PageTitle
            title={translate('title')}
            subtitle={translate('subtitle', { count: discountCodes.length })}
            className="mb-0"
          />

          <div className="flex items-center space-x-4 rtl:space-x-reverse">
            {/* Search */}
            <div className="relative">
              <div className="pointer-events-none absolute inset-y-0 start-0 flex items-center ps-3">
                <svg
                  className="h-5 w-5 text-gray-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </div>
              <input
                type="text"
                placeholder={translate('search')}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-64 rounded-lg border border-gray-300 py-2 ps-10 pe-3 focus:border-transparent focus:ring-2 focus:ring-yellow-400"
              />
            </div>

            {/* New Code Button */}
            <button
              onClick={handleNewCode}
              className="rounded-lg bg-yellow-400 px-6 py-2 font-medium text-white transition-colors hover:bg-yellow-500"
            >
              {translate('add')}
            </button>
          </div>
        </div>

        <ErrorBanner message={pageError} />

        {/* Discount Codes Table */}
        <DashboardTable
          data={filteredCodes}
          columns={columns}
          onRowClick={handleRowClick}
          loading={loading}
        />

        <EmptyCodesMessage
          filteredCount={filteredCodes.length}
          totalCount={discountCodes.length}
          isLoading={loading}
          searchTerm={searchTerm}
        />
      </PageContainer>

      {/* Create/Edit Modal */}
      <DiscountCodeModalContainer
        showModal={showModal}
        onClose={handleModalClose}
        onSave={handleSave}
        onDelete={handleDelete}
        editingCode={editingCode}
        trips={trips}
        saving={saving}
        organizationId={organizationId}
      />
    </div>
  );
}
