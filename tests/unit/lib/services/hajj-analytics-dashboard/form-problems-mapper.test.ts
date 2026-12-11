/* eslint-disable no-magic-numbers -- expected values of the fixture */
import { describe, expect, it } from 'vitest';

import {
  formProblemLabel,
  toFormProblems,
} from '@/lib/services/hajj-analytics-dashboard/form-problems-mapper';

import { emptySummary, fixtureSummary } from '../../../../stubs/hajj-analytics-summary';

// Card #687: "Problemen in het formulier".

describe('toFormProblems', () => {
  it('counts the attempts and the refusals, the most frequent first', () => {
    const problems = toFormProblems(fixtureSummary);

    expect(problems.attempts).toBe(170);
    expect(problems.errorCount).toBe(59);
    expect(problems.rows.map((row) => row.label)).toEqual([
      'Paspoortnummer',
      'E-mailadres',
      'Al eerder aangemeld',
      'Technische fout',
    ]);
    expect(problems.rows[0]).toEqual({ label: 'Paspoortnummer', visitors: 30, count: 41 });
  });

  it('has no rows without errors', () => {
    expect(toFormProblems(emptySummary())).toEqual({ attempts: 0, errorCount: 0, rows: [] });
  });
});

describe('formProblemLabel', () => {
  it('translates form fields in snake_case and camelCase and the refusal reasons', () => {
    expect(formProblemLabel('passport_number')).toBe('Paspoortnummer');
    expect(formProblemLabel('firstName')).toBe('Voornaam');
    expect(formProblemLabel('draft_expired')).toBe('Sessie verlopen');
  });

  it('shows an unknown key as it is', () => {
    expect(formProblemLabel('shoe_size')).toBe('shoe_size');
  });

  it('does not crash on a missing target', () => {
    expect(formProblemLabel(null)).toBe('Onbekend');
  });
});
