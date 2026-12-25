// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import NoAccountPagesNotice from '@/components/dashboard/NoAccountPagesNotice';
import HajjBulkConversionBody from '@/components/hajj/conversion/HajjBulkConversionBody';
import { HajjAccountLines } from '@/components/hajj/conversion/HajjConversionOutcome';

import { intlWrapper } from '../stubs/intl-wrapper';

// Card #819: what staff read when no mail could be sent for lack of account pages.

const wrapper = await intlWrapper('nl');

const PERSON = {
  personId: 'p1',
  name: 'Ahmed Ali',
  account: 'no_account_pages' as const,
  alreadyOnTrip: false,
};

describe('no account pages, staff notices', () => {
  it('shows on the trip when a pilgrim was added without a mail', () => {
    render(<NoAccountPagesNotice />, { wrapper });

    expect(screen.getByRole('status').textContent).toBe(
      "De pelgrim is aan de reis toegevoegd. Er is geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.",
    );
  });

  it('shows per traveller after a Hajj conversion', () => {
    render(<HajjAccountLines persons={[PERSON]} />, { wrapper });

    expect(screen.getByRole('listitem').textContent).toBe(
      "Ahmed Ali: Geen activatiemail verstuurd: geen accountpagina's ingesteld voor deze app.",
    );
  });

  it('keeps the traveller in the list of a bulk conversion', () => {
    const result = {
      trip: { id: 'trip-1', name: 'Hadj 2027', start_date: null, end_date: null },
      persons: [PERSON],
      documents: [],
      mail: 'sent',
    };
    render(
      <HajjBulkConversionBody
        onConvert={() => {}}
        state={
          {
            step: 'done',
            results: [{ id: 'r1', registrationNumber: 'H-7', outcome: 'converted', result }],
            error: null,
          } as never
        }
      />,
      { wrapper },
    );

    expect(screen.getByText(/Ahmed Ali: Geen activatiemail verstuurd/)).toBeTruthy();
  });
});
