'use client';

import { useTranslations } from 'next-intl';

// Card #757: the "Group" of a FAQ question of a trip (free text, for example
// Begeleiding, Betalen, Praktisch). A client site shows a group menu above the
// questions. The input suggests the groups already used in this trip.

export const FAQ_GROUPS_LIST_ID = 'trip-faq-groups';

interface FaqGroupInputProps {
  value: string;
  onChange: (value: string) => void;
}

export default function FaqGroupInput({ value, onChange }: FaqGroupInputProps) {
  const translate = useTranslations('trips.detail.bookingSettings');
  return (
    <input
      type="text"
      list={FAQ_GROUPS_LIST_ID}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-label={translate('headers.group')}
      placeholder={translate('groupPlaceholder')}
      className="rounded-lg border border-yellow-400 px-3 py-2 transition-colors focus:border-yellow-400 focus:ring-2 focus:ring-yellow-400"
    />
  );
}

export function FaqGroupOptions({ groups }: { groups: string[] }) {
  return (
    <datalist id={FAQ_GROUPS_LIST_ID}>
      {groups.map((group) => (
        <option key={group} value={group} />
      ))}
    </datalist>
  );
}
