/* eslint-disable no-magic-numbers -- boundaries are the test data */
import { describe, expect, it } from 'vitest';

import { parseServerProblems, passwordProblemMessage } from '@/lib/auth-policy/password-messages';
import { evaluatePassword } from '@/lib/auth-policy/password-policy';

describe('evaluatePassword', () => {
  it('counts 8 code points for too_short and 72 bytes for too_long', () => {
    expect(evaluatePassword('Aa1!xxx').problems).toEqual(['too_short']);
    expect(evaluatePassword('Aa1!xxxx').ok).toBe(true);
    expect(evaluatePassword(`Aa1!${'😀'.repeat(4)}`).ok).toBe(true);
    expect(evaluatePassword(`Aa1!${'x'.repeat(69)}`).problems).toEqual(['too_long']);
  });

  it('does not count a space as a symbol', () => {
    expect(evaluatePassword('Wel 01 aa').problems).toEqual(['missing_symbol']);
  });

  it('reports every failure in the backend order', () => {
    expect(evaluatePassword('abc').problems).toEqual([
      'too_short',
      'missing_uppercase',
      'missing_digit',
      'missing_symbol',
    ]);
  });
});

describe('password messages', () => {
  it('keeps only known server problems', () => {
    expect(parseServerProblems(['leaked', 'nope', 'too_short'])).toEqual(['leaked', 'too_short']);
    expect(parseServerProblems(undefined)).toEqual([]);
  });

  it('has the contract copy for leaked and too_long', () => {
    expect(passwordProblemMessage('leaked')).toBe(
      'Dit wachtwoord komt voor in een bekend datalek. Kies een ander wachtwoord.',
    );
    expect(passwordProblemMessage('too_long')).toBe(
      'Het wachtwoord is te lang (maximaal 72 bytes).',
    );
  });
});

describe('strength advice', () => {
  it('has personal tokens and labels that never touch the rule', async () => {
    const { personalTokens, passwordScore } = await import('@/lib/auth-policy/password-strength');
    const { loadPasswordPolicy } = await import('@/lib/auth-policy/password-policy-loader');
    const { passwordStrengthLabel } = await import('@/lib/auth-policy/password-messages');
    expect(personalTokens({ firstName: 'Jan', lastName: 'Piet Piet' })).toEqual([
      'piet',
      'rihlaah',
    ]);
    await loadPasswordPolicy();
    expect(passwordScore('Welkom01!')).toBeLessThan(3);
    expect(evaluatePassword('Welkom01!').ok).toBe(true);
    expect(passwordStrengthLabel(0)).toBe('Zwak');
  });
});
