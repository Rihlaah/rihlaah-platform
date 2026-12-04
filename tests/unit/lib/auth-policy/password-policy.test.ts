/* eslint-disable no-magic-numbers -- boundaries and scores are the test data */
import { beforeAll, describe, expect, it } from 'vitest';

import { parseServerProblems, passwordStrengthLabel } from '@/lib/auth-policy/password-messages';
import {
  evaluateBasicProblems,
  evaluatePassword,
  isStrengthEstimatorReady,
  personalTokens,
} from '@/lib/auth-policy/password-policy';
import { loadPasswordPolicy } from '@/lib/auth-policy/password-policy-loader';

describe('personalTokens', () => {
  it('always contains rihlaah', () => {
    expect(personalTokens()).toEqual(['rihlaah']);
  });

  it('takes the e-mail local part before the last @ and splits on non-alphanumerics', () => {
    const tokens = personalTokens({ email: 'jan.de-vries@example.nl' });
    expect(tokens).toEqual(expect.arrayContaining(['vries']));
    expect(tokens).not.toContain('example');
    expect(personalTokens({ email: 'a@b@piet.jansen@x.nl' })).toContain('jansen');
  });

  it('drops tokens shorter than 4 code points and de-duplicates', () => {
    expect(personalTokens({ firstName: 'Jan', lastName: 'Piet Piet' })).toEqual([
      'piet',
      'rihlaah',
    ]);
  });

  it('counts code points, not UTF-16 units, and keeps accented letters', () => {
    expect(personalTokens({ firstName: 'Zoë' })).toEqual(['rihlaah']);
    expect(personalTokens({ firstName: 'Zoëé' })).toContain('zoëé');
    expect(personalTokens({ firstName: '😀😀😀😀' })).toEqual(['rihlaah']);
  });

  it('splits organization names into words', () => {
    expect(personalTokens({ organizationNames: ['Al-Noor Reizen B.V.'] })).toEqual([
      'noor',
      'reizen',
      'rihlaah',
    ]);
  });
});

describe('evaluateBasicProblems', () => {
  it('counts 12 code points for too_short and 72 bytes for too_long', () => {
    expect(evaluateBasicProblems('x'.repeat(11))).toEqual(['too_short']);
    expect(evaluateBasicProblems('x'.repeat(12))).toEqual([]);
    expect(evaluateBasicProblems('😀'.repeat(12))).toEqual([]);
    expect(evaluateBasicProblems('x'.repeat(73))).toEqual(['too_long']);
    expect(evaluateBasicProblems('😀'.repeat(19))).toEqual(['too_long']);
  });

  it('matches personal tokens case-insensitively', () => {
    expect(evaluateBasicProblems('xxxRIHLAAHxxxx')).toEqual(['contains_personal_info']);
  });
});

describe('evaluatePassword', () => {
  beforeAll(async () => {
    await loadPasswordPolicy();
  });

  it('is ready after loading and loading twice is harmless', async () => {
    expect(isStrengthEstimatorReady()).toBe(true);
    await expect(loadPasswordPolicy()).resolves.toBeUndefined();
  });

  it('reports every failure in the backend order', () => {
    const verdict = evaluatePassword('password', {});
    expect(verdict.ok).toBe(false);
    expect(verdict.problems).toEqual(['too_short', 'too_guessable']);
  });
});

describe('password messages', () => {
  it('keeps only known server problems', () => {
    expect(parseServerProblems(['leaked', 'nope', 'too_short'])).toEqual(['leaked', 'too_short']);
    expect(parseServerProblems(undefined)).toEqual([]);
  });

  it('labels the five meter steps in words', () => {
    expect([0, 1, 2, 3, 4].map(passwordStrengthLabel)).toEqual([
      'Zwak',
      'Zwak',
      'Matig',
      'Goed',
      'Sterk',
    ]);
  });
});
