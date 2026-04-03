'use client';

import { useState } from 'react';

import { hasRole } from '@/lib/helpers/role-utils';

import StandardModal from './StandardModal';

import type { UserOrganisation } from '@/lib/types';

interface OrganisationSelectModalProps {
  isOpen: boolean;
  organisations: UserOrganisation[];
  onSelect: (organisatieId: string) => void;
  onClose?: () => void;
}

export default function OrganisationSelectModal({
  isOpen,
  organisations,
  onSelect,
  onClose,
}: OrganisationSelectModalProps) {
  const [selectedOrganisatieId, setSelectedOrganisatieId] = useState<string | null>(null);

  const handleSelect = () => {
    if (selectedOrganisatieId) {
      onSelect(selectedOrganisatieId);
      setSelectedOrganisatieId(null);
    }
  };

  const getRoleDisplayName = (role: string[] | string) => {
    const roles = Array.isArray(role) ? role : [role];
    if (roles.length === 0) {return 'Onbekend';}

    const roleNames: Record<string, string> = {
      admin: 'Admin',
      organisator: 'Organisator',
      guide: 'Begeleider',
      pilgrim: 'Pelgrim',
    };

    return roles.map((r) => roleNames[r] || r).join(', ');
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'actief':
        return 'bg-green-100 text-green-800';
      case 'inactief':
        return 'bg-red-100 text-red-800';
      case 'pending':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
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
            <button
              key={org.organisatie_id}
              onClick={() => setSelectedOrganisatieId(org.organisatie_id)}
              className={`w-full rounded-lg border-2 p-4 text-left transition-all ${
                selectedOrganisatieId === org.organisatie_id
                  ? 'border-yellow-500 bg-yellow-50'
                  : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h4 className="mb-1 text-lg font-semibold text-gray-900">
                    {org.organisatie?.bedrijfsnaam || 'Onbekende organisatie'}
                  </h4>
                  <div className="mt-2 flex items-center gap-3">
                    <span className="text-sm text-gray-600">
                      Rol: {getRoleDisplayName(org.role)}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${getStatusColor(org.status)}`}
                    >
                      {org.status}
                    </span>
                  </div>
                </div>
                {selectedOrganisatieId === org.organisatie_id && (
                  <svg
                    className="ml-2 h-6 w-6 flex-shrink-0 text-yellow-500"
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
          ))
        )}
      </div>

      <div className="mt-8 flex justify-center space-x-4">
        {onClose && (
          <button
            onClick={onClose}
            className="min-w-[140px] rounded-lg border-2 border-yellow-500 bg-white px-8 py-3 font-medium text-yellow-500 transition-colors hover:bg-yellow-50"
          >
            Annuleren
          </button>
        )}
        <button
          onClick={handleSelect}
          disabled={!selectedOrganisatieId}
          className="min-w-[140px] rounded-lg bg-yellow-500 px-8 py-3 font-medium text-white transition-colors hover:bg-yellow-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Bevestigen
        </button>
      </div>
    </StandardModal>
  );
}
