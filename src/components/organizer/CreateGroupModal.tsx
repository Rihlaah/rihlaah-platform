'use client';

import { useEffect, useState } from 'react';

import GuideCheckboxList from '@/components/forms/GuideCheckboxList';
import StandardModal from '@/components/modals/StandardModal';

import type { GroupGuide } from '@/lib/types';

interface CreateGroupModalProps {
  isOpen: boolean;
  groupName: string;
  guides: GroupGuide[];
  creating: boolean;
  onClose: () => void;
  onCreate: (guideIds: string[]) => void;
}

// The parent can close the modal after a successful create without calling
// onClose, so the selection is cleared whenever the modal is no longer open.
function useSelectionClearedOnClose(isOpen: boolean) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  useEffect(() => {
    if (!isOpen) {
      setSelectedIds([]);
    }
  }, [isOpen]);
  return [selectedIds, setSelectedIds] as const;
}

// Card #610: the group creation flow offers the same guide multi-select as
// "Groep bewerken". No guide selected = a group without guides.
export default function CreateGroupModal({
  isOpen,
  groupName,
  guides,
  creating,
  onClose,
  onCreate,
}: CreateGroupModalProps) {
  const [selectedIds, setSelectedIds] = useSelectionClearedOnClose(isOpen);

  const handleClose = () => {
    setSelectedIds([]);
    onClose();
  };

  return (
    <StandardModal
      isOpen={isOpen}
      title="Groep toevoegen"
      onClose={handleClose}
      maxWidth="md"
      showCloseButton={false}
    >
      <p className="mb-4 text-gray-700">{groupName}</p>
      <GuideCheckboxList
        guides={guides}
        selectedIds={selectedIds}
        onChange={setSelectedIds}
        disabled={creating}
      />
      <div className="mt-6 flex justify-end gap-3">
        <button
          type="button"
          onClick={handleClose}
          disabled={creating}
          className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
        >
          Annuleren
        </button>
        <button
          type="button"
          onClick={() => onCreate(selectedIds)}
          disabled={creating}
          className="rounded-lg bg-yellow-400 px-4 py-2 text-gray-800 transition-colors hover:bg-yellow-500 disabled:opacity-50"
        >
          {creating ? 'Aanmaken...' : 'Aanmaken'}
        </button>
      </div>
    </StandardModal>
  );
}
