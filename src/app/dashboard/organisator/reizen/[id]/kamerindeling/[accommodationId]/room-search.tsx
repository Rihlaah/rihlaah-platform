'use client';

import { useTranslations } from 'next-intl';

import { guideAssignmentName } from '@/lib/helpers/room-guides';
import { roomOrganizerNames } from '@/lib/helpers/room-organizers';
import InputField from '@/components/forms/InputField';

import type { RoomAvailability } from '@/lib/types';

function matchesRoomSearch(room: RoomAvailability, searchTerm: string): boolean {
  if (room.room_number.toLowerCase().includes(searchTerm)) {
    return true;
  }
  if (room.room_type.toLowerCase().includes(searchTerm)) {
    return true;
  }
  const guides = (room.guide_assignments ?? []).map((guide) => guideAssignmentName(guide, []));
  const others = [...guides, ...roomOrganizerNames(room)];
  if (others.some((name) => name.toLowerCase().includes(searchTerm))) {
    return true;
  }
  return (room.assignments ?? []).some((assignment) => {
    const pilgrim = assignment.pilgrim;
    if (!pilgrim) {
      return false;
    }
    const fullName = `${pilgrim.first_name || ''} ${pilgrim.last_name || ''}`.toLowerCase();
    return (
      fullName.includes(searchTerm) ||
      (pilgrim.first_name || '').toLowerCase().includes(searchTerm) ||
      (pilgrim.last_name || '').toLowerCase().includes(searchTerm)
    );
  });
}

export function filterRoomsBySearch(
  rooms: RoomAvailability[],
  searchQuery: string,
): RoomAvailability[] {
  const trimmed = searchQuery.trim();
  if (!trimmed) {
    return rooms;
  }
  const searchTerm = trimmed.toLowerCase();
  return rooms.filter((room) => matchesRoomSearch(room, searchTerm));
}

interface RoomSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export default function RoomSearchField({ value, onChange }: RoomSearchFieldProps) {
  const translate = useTranslations('common');
  return (
    <div className="flex items-center space-x-2 rtl:space-x-reverse">
      <InputField
        type="text"
        value={value}
        onChange={onChange}
        placeholder={translate('actions.search')}
        className="ps-10 pe-4"
      />
      <svg
        className="absolute start-3 top-2.5 h-5 w-5 text-gray-400"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
        />
      </svg>
    </div>
  );
}
