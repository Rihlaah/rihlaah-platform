import StandardModal from '@/components/modals/StandardModal';

import type { ReactNode } from 'react';

export interface DialogAction {
  label: string;
  onClick: () => void;
  primary?: boolean;
  disabled?: boolean;
}

const PRIMARY = 'bg-yellow-500 text-white hover:bg-yellow-600';
const OUTLINE = 'border-2 border-yellow-500 bg-white text-yellow-500 hover:bg-yellow-50';

interface StayDialogProps {
  title: string;
  onClose: () => void;
  actions: DialogAction[];
  children: ReactNode;
}

/** A question of the side-by-side room page, with its own body and buttons. */
export default function StayDialog({ title, onClose, actions, children }: StayDialogProps) {
  return (
    <StandardModal isOpen title={title} onClose={onClose} showCloseButton={false} maxWidth="lg">
      <div className="space-y-4 text-gray-800" data-ph-mask>
        {children}
        <div className="flex flex-wrap justify-end gap-3 pt-4">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              disabled={action.disabled}
              className={`rounded-lg px-6 py-3 font-medium transition-colors disabled:opacity-50 ${
                action.primary ? PRIMARY : OUTLINE
              }`}
            >
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </StandardModal>
  );
}
