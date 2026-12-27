// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import NoAccountPagesNotice from '@/components/dashboard/NoAccountPagesNotice';
import HajjBulkConversionResult from '@/components/hajj/conversion/HajjBulkConversionResult';
import HajjConversionOutcome from '@/components/hajj/conversion/HajjConversionOutcome';

import { intlWrapper } from '../stubs/intl-wrapper';

// Card #819: what staff read when no mail could be sent for lack of account pages.

const wrapper = await intlWrapper('nl');

const PERSON = {
  personId: 'p1',
  name: 'Ahmed Ali',
  firstName: 'Ahmed',
  isMainApplicant: true,
  account: 'no_account_pages' as const,
  alreadyOnTrip: false,
};

const RESULT = {
  registrationNumber: 'H-7',
  trip: { id: 'trip-1', name: 'Hadj 2027', startDate: null, endDate: null },
  persons: [PERSON],
  documents: [],
  mail: 'sent' as const,
  mailAddress: 'a@example.com',
};

describe('no account pages, staff notices', () => {
  it('shows on the trip when a pilgrim was added without a mail', () => {
    render(<NoAccountPagesNotice />, { wrapper });

    expect(screen.getByRole('status').textContent).toBe(
      "De pelgrim is aan de reis toegevoegd. Er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.",
    );
  });

  it('shows per traveller after a Hajj conversion', () => {
    render(<HajjConversionOutcome result={RESULT} onClose={() => {}} />, { wrapper });

    expect(screen.getByRole('listitem').textContent).toContain(
      "geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app",
    );
  });

  it('keeps the traveller in the list of a bulk conversion', () => {
    render(
      <HajjBulkConversionResult
        rows={[]}
        results={[
          { id: 'r1', registrationNumber: 'H-7', outcome: 'converted' as const, result: RESULT },
        ]}
        error={null}
        onClose={() => {}}
      />,
      { wrapper },
    );

    expect(screen.getByText(/Ahmed Ali: geen activatiemail verstuurd/)).toBeTruthy();
  });
});
