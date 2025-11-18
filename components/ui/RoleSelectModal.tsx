'use client'

import { useState } from 'react'
import StandardModal from './StandardModal'

interface RoleSelectModalProps {
  isOpen: boolean
  roles: string[]
  onSelect: (role: string) => void
  onClose?: () => void
}

export default function RoleSelectModal({
  isOpen,
  roles,
  onSelect,
  onClose
}: RoleSelectModalProps) {
  const [selectedRole, setSelectedRole] = useState<string | null>(null)

  const handleSelect = () => {
    if (selectedRole) {
      onSelect(selectedRole)
      setSelectedRole(null)
    }
  }

  const getRoleDisplayName = (role: string) => {
    const roleNames: Record<string, string> = {
      'admin': 'Admin',
      'organisator': 'Organisator',
      'guide': 'Begeleider',
      'pilgrim': 'Pelgrim'
    }
    return roleNames[role] || role
  }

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
          <p className="text-gray-600 text-center py-4">
            Geen rollen gevonden.
          </p>
        ) : (
          roles.map((role) => (
            <button
              key={role}
              onClick={() => setSelectedRole(role)}
              className={`w-full p-4 border-2 rounded-lg text-left transition-all ${
                selectedRole === role
                  ? 'border-yellow-500 bg-yellow-50'
                  : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50'
              }`}
            >
              <div className="flex justify-between items-center">
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 text-lg">
                    {getRoleDisplayName(role)}
                  </h4>
                </div>
                {selectedRole === role && (
                  <svg className="w-6 h-6 text-yellow-500 flex-shrink-0 ml-2" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                  </svg>
                )}
              </div>
            </button>
          ))
        )}
      </div>

      <div className="flex justify-center space-x-4 mt-8">
        {onClose && (
          <button
            onClick={onClose}
            className="px-8 py-3 text-yellow-500 bg-white border-2 border-yellow-500 rounded-lg hover:bg-yellow-50 font-medium transition-colors min-w-[140px]"
          >
            Annuleren
          </button>
        )}
        <button
          onClick={handleSelect}
          disabled={!selectedRole}
          className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors min-w-[140px]"
        >
          Bevestigen
        </button>
      </div>
    </StandardModal>
  )
}

