'use client';

import { useState } from 'react';

import StandardModal from './StandardModal';

interface RoleSelectModalProps {
  isOpen: boolean;
  roles: string[];
  onSelect: (role: string) => void;
  onClose?: () => void;
}

const ROLE_DISPLAY_NAMES: Record<string, string> = {
  admin: 'Admin',
  organisator: 'Organisator',
  guide: 'Begeleider',
  pilgrim: 'Pelgrim',
};

function CheckIcon() {
  return (
    <svg className="ml-2 h-6 w-6 shrink-0 text-yellow-500" fill="currentColor" viewBox="0 0 20 20">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function RoleOption({
  role,
  isSelected,
  onSelect,
}: {
  role: string;
  isSelected: boolean;
  onSelect: () => void;
}) {
  const borderClass = isSelected
    ? 'border-yellow-500 bg-yellow-50'
    : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full rounded-lg border-2 p-4 text-left transition-all ${borderClass}`}
    >
      <div className="flex items-center justify-between">
        <div className="flex-1">
          <h4 className="text-lg font-semibold text-gray-900">
            {ROLE_DISPLAY_NAMES[role] || role}
          </h4>
        </div>
        {isSelected && <CheckIcon />}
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

export default function RoleSelectModal({
  isOpen,
  roles,
  onSelect,
  onClose,
}: RoleSelectModalProps) {
  const [selectedRole, setSelectedRole] = useState<string | null>(null);

  const handleSelect = () => {
    if (selectedRole) {
      onSelect(selectedRole);
      setSelectedRole(null);
    }
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title="Met welke rol wil je inloggen?"
      onClose={onClose || (() => {})}
      showCloseButton={false}
      maxWidth="md"
    >
      <div className="space-y-4">
        {roles.length === 0 ? (
          <p className="py-4 text-center text-gray-600">Geen rollen gevonden.</p>
        ) : (
          roles.map((role) => (
            <RoleOption
              key={role}
              role={role}
              isSelected={selectedRole === role}
              onSelect={() => setSelectedRole(role)}
            />
          ))
        )}
      </div>
      <SelectModalFooter selectedValue={selectedRole} onClose={onClose} onConfirm={handleSelect} />
    </StandardModal>
  );
}
