import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import MobileRoomsStep from '@/components/booking/MobileRoomsStep';

import { intlWrapper } from '../../stubs/intl-wrapper';

import RoomSelectionSection from '@/app/(public)/book/[orgSlug]/[tripSlug]/RoomSelectionSection';

// Card #703: a name the organisation typed ("2-persoons") next to Arabic text read "persoons-2".
// The default booking flow wraps it in <bdi>, so it keeps its own order in every language.

const ROOM = { id: 'room-1', room_type: '2-persoons', price_per_person: 1000 };

describe('room type names in the default booking flow', () => {
  it.each(['nl', 'ar'] as const)(
    'wraps the name in a <bdi> on the desktop card in %s',
    async (locale) => {
      render(
        <RoomSelectionSection
          roomtypes={[ROOM]}
          selectedRooms={{}}
          updateRoom={vi.fn()}
          trackEvent={vi.fn()}
        />,
        { wrapper: await intlWrapper(locale) },
      );

      const name = screen.getByText('2-persoons');
      expect(name.tagName).toBe('BDI');
    },
  );

  it.each(['nl', 'ar'] as const)(
    'wraps the name in a <bdi> on the mobile card in %s',
    async (locale) => {
      render(
        <MobileRoomsStep
          roomtypes={[ROOM]}
          selectedRooms={{}}
          updateRoom={vi.fn()}
          trackEvent={vi.fn()}
          isSoldOut={false}
          backgroundColor="#fff"
          buttonColor={null}
        />,
        { wrapper: await intlWrapper(locale) },
      );

      expect(screen.getByText('2-persoons').tagName).toBe('BDI');
    },
  );
});
