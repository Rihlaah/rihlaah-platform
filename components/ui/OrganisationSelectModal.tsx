'use client'

import { useState } from 'react'
import StandardModal from './StandardModal'
import { hasRole } from '@/lib/roleUtils'
import type { UserOrganisation } from '@/lib/types'

interface OrganisationSelectModalProps {
  isOpen: boolean
  organisations: UserOrganisation[]
  onSelect: (organisatieId: string) => void
  onClose?: () => void
}

export default function OrganisationSelectModal({
  isOpen,
  organisations,
  onSelect,
  onClose
}: OrganisationSelectModalProps) {
  const [selectedOrganisatieId, setSelectedOrganisatieId] = useState<string | null>(null)

  const handleSelect = () => {
    if (selectedOrganisatieId) {
      onSelect(selectedOrganisatieId)
      setSelectedOrganisatieId(null)
    }
  }

  const getRoleDisplayName = (role: string[] | string) => {
    const roles = Array.isArray(role) ? role : [role]
    if (roles.length === 0) return 'Onbekend'
    
    const roleNames: Record<string, string> = {
      'admin': 'Admin',
      'organisator': 'Organisator',
      'guide': 'Begeleider',
      'pilgrim': 'Pelgrim'
    }
    
    return roles.map(r => roleNames[r] || r).join(', ')
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'actief': return 'bg-green-100 text-green-800'
      case 'inactief': return 'bg-red-100 text-red-800'
      case 'pending': return 'bg-yellow-100 text-yellow-800'
      default: return 'bg-gray-100 text-gray-800'
    }
  }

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
          <p className="text-gray-600 text-center py-4">
            Geen organisaties gevonden.
          </p>
        ) : (
          organisations.map((org) => (
            <button
              key={org.organisatie_id}
              onClick={() => setSelectedOrganisatieId(org.organisatie_id)}
              className={`w-full p-4 border-2 rounded-lg text-left transition-all ${
                selectedOrganisatieId === org.organisatie_id
                  ? 'border-yellow-500 bg-yellow-50'
                  : 'border-gray-200 hover:border-yellow-300 hover:bg-gray-50'
              }`}
            >
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 text-lg mb-1">
                    {org.organisatie?.bedrijfsnaam || 'Onbekende organisatie'}
                  </h4>
                  <div className="flex items-center gap-3 mt-2">
                    <span className="text-sm text-gray-600">
                      Rol: {getRoleDisplayName(org.role)}
                    </span>
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(org.status)}`}>
                      {org.status}
                    </span>
                  </div>
                </div>
                {selectedOrganisatieId === org.organisatie_id && (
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
          disabled={!selectedOrganisatieId}
          className="px-8 py-3 bg-yellow-500 text-white rounded-lg hover:bg-yellow-600 disabled:opacity-50 disabled:cursor-not-allowed font-medium transition-colors min-w-[140px]"
        >
          Bevestigen
        </button>
      </div>
    </StandardModal>
  )
}

