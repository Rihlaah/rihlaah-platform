'use client';

import { useTranslations } from 'next-intl';

import { Briefcase, Check, Settings, Smartphone, Users } from 'lucide-react';

import type { StaffRole } from '@/lib/types/staff';
import type { LucideIcon } from 'lucide-react';

const ROLE_ICONS: Record<StaffRole, LucideIcon> = {
  guide: Users,
  pilgrim: Briefcase,
  organizer: Settings,
  mobile_organizer: Smartphone,
};

interface StaffRoleOptionProps {
  id: string;
  role: StaffRole;
  isSelected: boolean;
  isActive: boolean;
  onActivate: () => void;
  onChoose: () => void;
}

/** One role of the list box: check mark, icon, name and what the role may do. */
export default function StaffRoleOption(props: StaffRoleOptionProps) {
  const { id, role, isSelected, isActive, onActivate, onChoose } = props;
  const translate = useTranslations('trips.guides.staff');
  const Icon = ROLE_ICONS[role];

  return (
    <li
      id={id}
      role="option"
      aria-selected={isSelected}
      // Keeps the focus on the combobox button.
      onMouseDown={(event) => event.preventDefault()}
      onMouseEnter={onActivate}
      onClick={onChoose}
      className={`flex cursor-pointer items-center gap-3 px-4 py-3 ${isActive ? 'bg-yellow-50' : ''}`}
    >
      <Check aria-hidden className={`h-5 w-5 shrink-0 ${isSelected ? '' : 'invisible'}`} />
      <span className="shrink-0 rounded-lg bg-yellow-100 p-2">
        <Icon aria-hidden className="h-6 w-6 text-gray-800" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
        <span data-role-name className="shrink-0 font-semibold text-gray-900 sm:w-44">
          {translate(`roles.${role}`)}
        </span>
        <span className="text-sm text-gray-600 sm:border-s sm:border-gray-200 sm:ps-4">
          {translate(`roleDescriptions.${role}`)}
        </span>
      </span>
    </li>
  );
}
