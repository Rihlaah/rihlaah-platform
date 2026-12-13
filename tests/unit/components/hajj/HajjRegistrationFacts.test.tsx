import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import HajjRegistrationFacts from '@/components/hajj/dashboard/HajjRegistrationFacts';

import type { HajjRegistrationDetail } from '@/lib/services/hajj-dashboard/hajj-dashboard-types';

const REGISTRATION: HajjRegistrationDetail = {
  id: 'r-1',
  registrationNumber: 'HJ-0001',
  season: { id: 's-1', slug: '2027', name: 'Hajj 2027' },
  createdAt: '2026-12-01T10:00:00Z',
  consentAt: null,
  companionCount: 2,
  contact: { firstName: 'Jan', lastName: 'Jansen', email: 'jan@example.com', phone: '0612345678' },
  mainBooker: null,
};

function maskedValue(text: string): boolean {
  return screen.getByText(text).closest('[data-ph-mask]') !== null;
}

// Card #667: replays must not show the main booker's personal data.
describe('HajjRegistrationFacts replay masking', () => {
  it('masks the main booker details', () => {
    render(<HajjRegistrationFacts registration={REGISTRATION} />);

    expect(maskedValue('Jan')).toBe(true);
    expect(maskedValue('jan@example.com')).toBe(true);
    expect(maskedValue('0612345678')).toBe(true);
  });

  it('leaves the registration number, season and labels readable', () => {
    render(<HajjRegistrationFacts registration={REGISTRATION} />);

    expect(maskedValue('HJ-0001')).toBe(false);
    expect(maskedValue('Hajj 2027')).toBe(false);
    expect(maskedValue('E-mail')).toBe(false);
  });
});
