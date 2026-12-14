'use client';

import { useMemo, useState } from 'react';
import { useTranslations } from 'next-intl';

import type { AdminPickerOrganization } from '@/lib/admin-org-session/types';

const KNOWN_STATUSES = ['active', 'inactive', 'pending'];

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
};

interface AdminOrganizationPickerProps {
  organizations: AdminPickerOrganization[];
  onConfirm: (organizationId: string) => void;
  confirmDisabled?: boolean;
}

function filterByCompanyName(
  organizations: AdminPickerOrganization[],
  query: string,
): AdminPickerOrganization[] {
  const normalizedQuery = query.trim().toLowerCase();
  if (!normalizedQuery) {
    return organizations;
  }
  return organizations.filter((organization) =>
    organization.companyName.toLowerCase().includes(normalizedQuery),
  );
}

function OrganizationRow({
  organization,
  isSelected,
  onSelect,
}: {
  organization: AdminPickerOrganization;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const translate = useTranslations('auth.selectOrganization');
  const borderClass = isSelected
    ? 'border-yellow-500 bg-yellow-50'
    : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50';
  const statusColor = STATUS_COLORS[organization.status] || 'bg-gray-100 text-gray-800';
  const statusLabel = KNOWN_STATUSES.includes(organization.status)
    ? translate(`status.${organization.status}`)
    : organization.status;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={isSelected}
      className={`w-full rounded-lg border-2 p-4 text-start transition-all ${borderClass}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h4 className="text-base font-semibold text-gray-900">
          <bdi>{organization.companyName}</bdi>
        </h4>
        <span
          className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}
        >
          {statusLabel}
        </span>
      </div>
    </button>
  );
}

function OrganizationRowList({
  organizations,
  selectedId,
  onSelect,
}: {
  organizations: AdminPickerOrganization[];
  selectedId: string | null;
  onSelect: (organizationId: string) => void;
}) {
  const translate = useTranslations('auth.selectOrganization');
  if (organizations.length === 0) {
    return <p className="py-4 text-center text-gray-600">{translate('noResults')}</p>;
  }
  return (
    <>
      {organizations.map((organization) => (
        <OrganizationRow
          key={organization.id}
          organization={organization}
          isSelected={selectedId === organization.id}
          onSelect={() => onSelect(organization.id)}
        />
      ))}
    </>
  );
}

export default function AdminOrganizationPicker({
  organizations,
  onConfirm,
  confirmDisabled = false,
}: AdminOrganizationPickerProps) {
  const translate = useTranslations('auth.selectOrganization');
  const translateCommon = useTranslations('common.actions');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const filteredOrganizations = useMemo(
    () => filterByCompanyName(organizations, query),
    [organizations, query],
  );

  return (
    <div className="space-y-4">
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={translate('search')}
        aria-label={translate('search')}
        className="w-full rounded-md border border-gray-300 bg-white px-4 py-3 text-gray-800 placeholder-gray-500 focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none"
      />
      <div className="max-h-96 space-y-3 overflow-y-auto">
        <OrganizationRowList
          organizations={filteredOrganizations}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      </div>
      <button
        type="button"
        onClick={() => selectedId && onConfirm(selectedId)}
        disabled={!selectedId || confirmDisabled}
        className="w-full rounded-md bg-yellow-400 px-4 py-3 font-bold text-white transition-colors hover:bg-yellow-500 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translateCommon('continue')}
      </button>
    </div>
  );
}
