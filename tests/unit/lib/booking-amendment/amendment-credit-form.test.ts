/* eslint-disable no-magic-numbers -- test-plan amounts are the fixtures */
import { describe, expect, it } from 'vitest';

import {
  buildCreditChoice,
  creditChoiceProblem,
  defaultCreditForm,
  ONLINE_EXCEEDS_REFUNDABLE_TEXT,
  retainedAmount,
} from '@/lib/booking-amendment/amendment-credit-form';
import { parseEuroInput } from '@/lib/booking-amendment/amendment-money-input';
import { creditChoiceMatchesCredit } from '@/lib/services/booking/amendment/amendment-credit-choice';

describe('credit choice (B19)', () => {
  it('full: defaults to as much online as refundable, the rest cash', () => {
    expect(defaultCreditForm('full', { credit: 1650, maxOnline: null })).toEqual({
      type: 'full',
      online: '1650',
      cash: '0',
    });
    expect(defaultCreditForm('full', { credit: 1200, maxOnline: 0 })).toEqual({
      type: 'full',
      online: '0',
      cash: '1200',
    });
    expect(defaultCreditForm('full', { credit: 200, maxOnline: 150.5 })).toEqual({
      type: 'full',
      online: '150.50',
      cash: '49.50',
    });
  });

  it('full: online + cash must equal the credit', () => {
    const form = { type: 'full' as const, online: '150', cash: '' };
    // nl-NL puts a non-breaking space after the euro sign.
    expect(creditChoiceProblem(form, { credit: 200, maxOnline: null })?.replace(/\s/g, ' ')).toBe(
      'Het totaal moet precies € 200,00 zijn',
    );
    const ok = { ...form, cash: '50' };
    expect(creditChoiceProblem(ok, { credit: 200, maxOnline: null })).toBeNull();
    expect(buildCreditChoice(ok, 200)).toEqual({
      type: 'full',
      online_amount: 150,
      cash_amount: 50,
      retained_amount: 0,
    });
  });

  it('partial (A5): online 2.000 of 2.090 retains 90 as wijzigingskosten', () => {
    const form = { type: 'partial' as const, online: '2000', cash: '' };
    expect(retainedAmount(form, 2090)).toBe(90);
    const choice = buildCreditChoice(form, 2090);
    expect(choice).toEqual({
      type: 'partial',
      online_amount: 2000,
      cash_amount: 0,
      retained_amount: 90,
    });
    expect(creditChoiceMatchesCredit(choice!, 2090)).toBe(true);
  });

  it('partial: refunding more than the credit is refused', () => {
    const form = { type: 'partial' as const, online: '2000', cash: '100' };
    expect(creditChoiceProblem(form, { credit: 2090, maxOnline: null })).toContain(
      'niet hoger zijn dan het tegoed',
    );
  });

  it('D1: online above what may go back online is refused, cash 1.200 passes', () => {
    const online = { type: 'full' as const, online: '100', cash: '1100' };
    expect(creditChoiceProblem(online, { credit: 1200, maxOnline: 0 })).toBe(
      ONLINE_EXCEEDS_REFUNDABLE_TEXT,
    );
    // Without refundable_online the server decides (ONLINE_EXCEEDS_REFUNDABLE).
    expect(creditChoiceProblem(online, { credit: 1200, maxOnline: null })).toBeNull();
    const cash = { type: 'full' as const, online: '0', cash: '1200' };
    expect(creditChoiceProblem(cash, { credit: 1200, maxOnline: 0 })).toBeNull();
    expect(buildCreditChoice(cash, 1200)).toEqual({
      type: 'full',
      online_amount: 0,
      cash_amount: 1200,
      retained_amount: 0,
    });
  });

  it('none: everything retained; keep: nothing moves', () => {
    const none = buildCreditChoice({ type: 'none', online: '5', cash: '5' }, 200);
    expect(none).toEqual({ type: 'none', online_amount: 0, cash_amount: 0, retained_amount: 200 });
    const keep = buildCreditChoice({ type: 'keep', online: '5', cash: '' }, 200);
    expect(keep).toEqual({ type: 'keep', online_amount: 0, cash_amount: 0, retained_amount: 0 });
    for (const choice of [none!, keep!]) {
      expect(creditChoiceMatchesCredit(choice, 200)).toBe(true);
    }
  });

  it('no credit: always keep with zeros', () => {
    expect(buildCreditChoice({ type: 'full', online: '10', cash: '' }, 0)).toEqual({
      type: 'keep',
      online_amount: 0,
      cash_amount: 0,
      retained_amount: 0,
    });
  });

  it('refuses amounts that are not euros', () => {
    expect(parseEuroInput('12,5')).toBe(12.5);
    expect(parseEuroInput('-3')).toBeNull();
    expect(buildCreditChoice({ type: 'full', online: 'abc', cash: '' }, 100)).toBeNull();
    expect(
      creditChoiceProblem(
        { type: 'full', online: 'abc', cash: '' },
        { credit: 100, maxOnline: null },
      ),
    ).toBe('Vul geldige bedragen in.');
  });
});
