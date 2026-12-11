/* eslint-disable no-magic-numbers -- boundaries are the test data */
import { describe, expect, it } from 'vitest';

import { buildPasswordFormState } from '@/lib/auth-policy/password-form-state';

const STRONG = 'Welkom01!';

describe('buildPasswordFormState', () => {
  it('is neutral and invalid while nothing is typed', () => {
    const state = buildPasswordFormState({ password: '', confirmation: '' });
    expect(state.valid).toBe(false);
    expect(state.checklist.map((item) => item.status)).toEqual(Array(5).fill('neutral'));
  });

  it('is valid for a password that passes and matches its confirmation', () => {
    const state = buildPasswordFormState({ password: STRONG, confirmation: STRONG });
    expect(state.valid).toBe(true);
    expect(state.checklist.every((item) => item.status === 'pass')).toBe(true);
  });

  it('is invalid when the confirmation differs', () => {
    const state = buildPasswordFormState({ password: STRONG, confirmation: `${STRONG}x` });
    expect(state.matches).toBe(false);
    expect(state.valid).toBe(false);
  });

  it('marks the failing checks and blocks the password', () => {
    const state = buildPasswordFormState({ password: 'password', confirmation: 'password' });
    const failing = state.checklist.filter((item) => item.status === 'fail').map((i) => i.problem);
    expect(failing).toEqual(['missing_uppercase', 'missing_digit', 'missing_symbol']);
    expect(state.valid).toBe(false);
  });

  it('adds a too_long row only when the password is too long', () => {
    const long = `Aa1!${'x'.repeat(70)}`;
    const state = buildPasswordFormState({ password: long, confirmation: long });
    expect(state.checklist.at(-1)).toEqual({ problem: 'too_long', status: 'fail' });
    expect(state.valid).toBe(false);
  });
});
