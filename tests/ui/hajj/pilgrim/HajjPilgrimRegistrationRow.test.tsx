import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjPilgrimRegistrationRow from '@/components/hajj/pilgrim/HajjPilgrimRegistrationRow';

import { intlWrapper } from '../../../stubs/intl-wrapper';

// Card #764: a Hajj registration stands among the bookings of a pilgrim.

const REGISTRATION = {
  id: 'r1',
  registrationNumber: 'HAJJ-2029-00508',
  createdAt: '2026-12-26T10:00:00Z',
  trip: { id: 't1', name: 'Hadj 2029 - A2700' },
};

describe('HajjPilgrimRegistrationRow', () => {
  it.each([
    ['nl', '26-12-2026', 'Ingedeeld', 'Via Nusuk'],
    ['en', null, 'Assigned to trip', 'Via Nusuk'],
    ['ar', null, 'تم التعيين لرحلة', 'عبر نسك'],
  ] as const)(
    'links the registration and the trip in %s',
    async (locale, date, status, payment) => {
      const wrapper = await intlWrapper(locale);
      render(
        <table>
          <tbody>
            <HajjPilgrimRegistrationRow registration={REGISTRATION} />
          </tbody>
        </table>,
        { wrapper },
      );

      expect(screen.getByRole('link', { name: 'HAJJ-2029-00508' })).toHaveAttribute(
        'href',
        '/dashboard/organisator/hadj/registraties/r1',
      );
      expect(screen.getByRole('link', { name: 'Hadj 2029 - A2700' })).toHaveAttribute(
        'href',
        '/dashboard/organisator/reizen/t1',
      );
      expect(screen.getByRole('cell', { name: status })).toBeInTheDocument();
      expect(screen.getByRole('cell', { name: payment })).toBeInTheDocument();
      if (date) {
        expect(screen.getByRole('cell', { name: date })).toBeInTheDocument();
      }
    },
  );
});
