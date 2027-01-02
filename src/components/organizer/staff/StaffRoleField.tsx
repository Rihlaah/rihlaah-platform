'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';

import { ChevronDown } from 'lucide-react';

import { STAFF_ROLES, type StaffRole } from '@/lib/types/staff';
import { useSelectOnlyCombobox } from '@/hooks/useSelectOnlyCombobox';

import StaffRoleOption from './StaffRoleOption';

interface StaffRoleFieldProps {
  value: StaffRole | null;
  onChange: (role: StaffRole) => void;
}

const BUTTON_CLASS =
  'flex w-full items-center justify-between gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-start focus:border-transparent focus:ring-2 focus:ring-yellow-400 focus:outline-none';

type Combobox = ReturnType<typeof useSelectOnlyCombobox<StaffRole>>;

function RoleList({ combobox, value }: { combobox: Combobox; value: StaffRole | null }) {
  const translate = useTranslations('trips.guides.staff');
  return (
    <ul
      id={combobox.listId}
      role="listbox"
      aria-label={translate('roleField')}
      className="absolute z-20 mt-1 w-full divide-y divide-gray-100 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg"
    >
      {STAFF_ROLES.map((role, index) => (
        <StaffRoleOption
          key={role}
          id={combobox.optionId(index)}
          role={role}
          isSelected={role === value}
          isActive={index === combobox.activeIndex}
          onActivate={() => combobox.setActiveIndex(index)}
          onChoose={() => combobox.choose(index)}
        />
      ))}
    </ul>
  );
}

/** Below the field: what to do first, or that travel staff cost no pilgrim fee. */
function useRoleHint(value: StaffRole | null): string | null {
  const translate = useTranslations('trips.guides.staff');
  if (!value) {
    return translate('roleHints.none');
  }
  return value === 'pilgrim' ? translate('roleHints.pilgrim') : null;
}

/** Card #869: which kind of staff member is added. Nothing is preselected. */
export default function StaffRoleField({ value, onChange }: StaffRoleFieldProps) {
  const translate = useTranslations('trips.guides.staff');
  const containerRef = useRef<HTMLDivElement>(null);
  const combobox = useSelectOnlyCombobox({
    values: STAFF_ROLES,
    selected: value,
    onSelect: onChange,
    containerRef,
  });
  const hint = useRoleHint(value);

  return (
    <div className="mb-6 rounded-lg bg-white p-8 shadow">
      <span id="staff-role-label" className="mb-2 block text-sm font-medium text-gray-700">
        {translate('roleField')}
      </span>
      <div ref={containerRef} className="relative">
        <button
          type="button"
          role="combobox"
          {...combobox.buttonProps}
          aria-expanded={combobox.isOpen}
          aria-controls={combobox.listId}
          aria-labelledby="staff-role-label"
          aria-required="true"
          aria-describedby={hint ? 'staff-role-hint' : undefined}
          className={BUTTON_CLASS}
        >
          <span>{value ? translate(`roles.${value}`) : translate('rolePlaceholder')}</span>
          <ChevronDown aria-hidden className="h-5 w-5 shrink-0" />
        </button>
        {combobox.isOpen && <RoleList combobox={combobox} value={value} />}
      </div>
      {hint && (
        <p id="staff-role-hint" className="mt-2 text-sm text-gray-600">
          {hint}
        </p>
      )}
    </div>
  );
}
