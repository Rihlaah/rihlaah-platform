'use client';

import { useState } from 'react';

import StandardModal from './StandardModal';

import type { UserOrganisation } from '@/lib/types';

interface OrganisationSelectModalProps {
  isOpen: boolean;
  organisations: UserOrganisation[];
  onSelect: (organisatieId: string) => void;
  onClose?: () => void;
}

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  admin: 'Admin',
  organisator: 'Organisator',
  guide: 'Begeleider',
  pilgrim: 'Pelgrim',
};

const STATUS_COLORS: Record<string, string> = {
  actief: 'bg-green-100 text-green-800',
  inactief: 'bg-red-100 text-red-800',
  pending: 'bg-yellow-100 text-yellow-800',
};

function formatRoleDisplay(role: string[] | string) {
  const roles = Array.isArray(role) ? role : [role];
  if (roles.length === 0) {
    return 'Onbekend';
  }
  return roles.map((role) => ROLE_DISPLAY_NAMES[role] || role).join(', ');
}

function OrganisationOption({
  org,
  isSelected,
  onSelect,
}: {
  org: UserOrganisation;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const borderClass = isSelected
    ? 'border-yellow-500 bg-yellow-50'
    : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50';
  const statusColor = STATUS_COLORS[org.status] || 'bg-gray-100 text-gray-800';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-lg border-2 p-4 text-left transition-all ${borderClass}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <h4 className="mb-1 text-lg font-semibold text-gray-900">
            {org.organisatie?.bedrijfsnaam || 'Onbekende organisatie'}
          </h4>
          <div className="mt-2 flex items-center gap-3">
            <span className="text-sm text-gray-600">Rol: {formatRoleDisplay(org.role)}</span>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}
            >
              {org.status}
            </span>
          </div>
        </div>
        {isSelected && (
          <svg
            className="ml-2 h-6 w-6 shrink-0 text-yellow-500"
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
  return (
    <div className="mt-8 flex justify-center space-x-4">
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
        >
          Annuleren
        </button>
      )}
      <button
        type="button"
        onClick={onConfirm}
        disabled={!selectedValue}
        className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Bevestigen
      </button>
    </div>
  );
}

export default function OrganisationSelectModal({
  isOpen,
  organisations,
  onSelect,
  onClose,
}: OrganisationSelectModalProps) {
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
      title="Bij welke organisatie wil je inloggen?"
      onClose={onClose || (() => {})}
      showCloseButton={false}
      maxWidth="md"
    >
      <div className="space-y-4">
        {organisations.length === 0 ? (
          <p className="py-4 text-center text-gray-600">Geen organisaties gevonden.</p>
        ) : (
          organisations.map((org) => (
            <OrganisationOption
              key={org.organisatie_id}
              org={org}
              isSelected={selectedId === org.organisatie_id}
              onSelect={() => setSelectedId(org.organisatie_id)}
            />
          ))
        )}
      </div>
      <SelectModalFooter selectedValue={selectedId} onClose={onClose} onConfirm={handleSelect} />
    </StandardModal>
  );
}
