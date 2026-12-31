'use client';

import { useTranslations } from 'next-intl';

import { isStaffRole, STAFF_ROLES, type StaffRole } from '@/lib/types/staff';

interface StaffRoleFieldProps {
  value: StaffRole | null;
  onChange: (role: StaffRole | null) => void;
}

/** Card #869: which kind of staff member is added. Nothing is preselected. */
export default function StaffRoleField({ value, onChange }: StaffRoleFieldProps) {
  const translate = useTranslations('trips.guides.staff');

  return (
    <div className="mb-6 rounded-lg bg-white p-8 shadow">
      <label htmlFor="staff-role" className="mb-2 block text-sm font-medium text-gray-700">
        {translate('roleField')}
      </label>
      <select
        id="staff-role"
        required
        value={value ?? ''}
        onChange={(event) => onChange(isStaffRole(event.target.value) ? event.target.value : null)}
        aria-describedby="staff-role-hint"
        className="w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-transparent focus:ring-2 focus:ring-yellow-400 md:w-1/2"
      >
        <option value="">{translate('rolePlaceholder')}</option>
        {STAFF_ROLES.map((role) => (
          <option key={role} value={role}>
            {translate(`roles.${role}`)}
          </option>
        ))}
      </select>
      <p id="staff-role-hint" className="mt-2 text-sm text-gray-600">
        {translate(value ? `roleHints.${value}` : 'roleHints.none')}
      </p>
    </div>
  );
}
