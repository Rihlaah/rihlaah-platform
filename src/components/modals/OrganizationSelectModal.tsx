'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';

import { filterWebAccessibleRoles, getPrimaryRole } from '@/lib/helpers/role-utils';

import StandardModal from './StandardModal';

import type { UserOrganization } from '@/lib/types';

interface OrganizationSelectModalProps {
  isOpen: boolean;
  organizations: UserOrganization[];
  onSelect: (organizationId: string) => void;
  onClose?: () => void;
}

const KNOWN_ROLES = ['organizer', 'guide', 'pilgrim', 'app_organizer'];

const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  inactive: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
};

const KNOWN_STATUSES = ['active', 'inactive', 'pending'];

function resolveActiveWebRole(role: string[] | string): string | null {
  const roles = Array.isArray(role) ? role : [role];
  return getPrimaryRole(filterWebAccessibleRoles(roles));
}

function RoleBadge({ role, isActive }: { role: string; isActive: boolean }) {
  const translate = useTranslations('auth.roleNames');
  const label = KNOWN_ROLES.includes(role) ? translate(role) : role;
  const styleClass = isActive
    ? 'bg-yellow-100 text-yellow-800 ring-1 ring-yellow-500'
    : 'bg-gray-100 text-gray-600';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styleClass}`}
    >
      {label}
    </span>
  );
}

function RoleBadgeList({ role }: { role: string[] | string }) {
  const translate = useTranslations('auth.organizationSelect');
  const roles = Array.isArray(role) ? role : [role];
  if (roles.length === 0) {
    return <span className="text-sm text-gray-600">{translate('unknownRole')}</span>;
  }
  const activeRole = resolveActiveWebRole(role);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm text-gray-600">{translate('roleLabel')}</span>
      {roles.map((roleName) => (
        <RoleBadge key={roleName} role={roleName} isActive={roleName === activeRole} />
      ))}
    </div>
  );
}

function StatusBadge({ status }: { status: UserOrganization['status'] }) {
  const translate = useTranslations('auth.selectOrganization.status');
  const statusColor = STATUS_COLORS[status] || 'bg-gray-100 text-gray-800';
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}
    >
      {KNOWN_STATUSES.includes(status) ? translate(status) : status}
    </span>
  );
}

function OrganizationOption({
  org,
  isSelected,
  onSelect,
}: {
  org: UserOrganization;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const translate = useTranslations('auth');
  const borderClass = isSelected
    ? 'border-yellow-500 bg-yellow-50'
    : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-lg border-2 p-4 text-start transition-all ${borderClass}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <h4 className="mb-1 text-lg font-semibold text-gray-900">
            {org.organization?.company_name || translate('organizationSelect.unknownOrganization')}
          </h4>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <RoleBadgeList role={org.role} />
            <StatusBadge status={org.status} />
          </div>
        </div>
        {isSelected && (
          <svg
            className="ms-2 h-6 w-6 shrink-0 text-yellow-500"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
              clipRule="evenodd"
            />
          </svg>
        )}
      </div>
    </button>
  );
}

function SelectModalFooter({
  selectedValue,
  onClose,
  onConfirm,
}: {
  selectedValue: string | null;
  onClose?: () => void;
  onConfirm: () => void;
}) {
  const translate = useTranslations('common.actions');
  return (
    <div className="mt-8 flex justify-center gap-4">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
        >
          {translate('cancel')}
        </button>
      )}
      <button
        type="button"
        onClick={onConfirm}
        disabled={!selectedValue}
        className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {translate('confirm')}
      </button>
    </div>
  );
}

export default function OrganizationSelectModal({
  isOpen,
  organizations,
  onSelect,
  onClose,
}: OrganizationSelectModalProps) {
  const translate = useTranslations('auth');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const handleSelect = () => {
    if (selectedId) {
      onSelect(selectedId);
      setSelectedId(null);
    }
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title={translate('organizationSelect.title')}
      onClose={onClose || (() => {})}
      showCloseButton={false}
      maxWidth="md"
    >
      <div className="space-y-4">
        {organizations.length === 0 ? (
          <p className="py-4 text-center text-gray-600">
            {translate('selectOrganization.noResults')}
          </p>
        ) : (
          organizations.map((org) => (
            <OrganizationOption
              key={org.organization_id}
              org={org}
              isSelected={selectedId === org.organization_id}
              onSelect={() => setSelectedId(org.organization_id)}
            />
          ))
        )}
      </div>
      <SelectModalFooter selectedValue={selectedId} onClose={onClose} onConfirm={handleSelect} />
    </StandardModal>
  );
}
