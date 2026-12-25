import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import HajjRegistrationFacts from '@/components/hajj/dashboard/HajjRegistrationFacts';

import { registrationDetail } from '../../../stubs/hajj-detail';
import { intlWrapper } from '../../../stubs/intl-wrapper';

let wrapper: Awaited<ReturnType<typeof intlWrapper>>;

beforeAll(async () => {
  wrapper = await intlWrapper('nl');
});

const REGISTRATION = registrationDetail({
  id: 'r-1',
  registrationNumber: 'HJ-0001',
  season: { id: 's-1', slug: '2027', name: 'Hajj 2027', maxPersons: 4 },
  companionCount: 2,
  customAnswers: [
    { id: 'q1', question: 'Rolstoel nodig?', kind: 'text', answer: 'Ja, voor mijn vader' },
  ],
});

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) {
    delete process.env.TZ;
    return;
  }
  process.env.TZ = ORIGINAL_TZ;
});

function maskedValue(text: string): boolean {
  return screen.getByText(text).closest('[data-ph-mask]') !== null;
}

// Card #667: replays must not show personal data.
describe('HajjRegistrationFacts replay masking', () => {
  it('masks the answers to the organiser questions', () => {
    render(<HajjRegistrationFacts registration={REGISTRATION} />, { wrapper });

    expect(maskedValue('Ja, voor mijn vader')).toBe(true);
  });

  it('leaves the registration number, season and labels readable', () => {
    render(<HajjRegistrationFacts registration={REGISTRATION} />, { wrapper });

    expect(maskedValue('HJ-0001')).toBe(false);
    expect(maskedValue('Hajj 2027')).toBe(false);
    expect(maskedValue('Aantal medereizigers')).toBe(false);
  });
});
