/* eslint-disable no-magic-numbers -- boundaries and scores are the test data */
import { beforeAll, describe, expect, it } from 'vitest';

import {
  buildPasswordFormState,
  type PasswordFormInput,
} from '@/lib/auth-policy/password-form-state';
import { loadPasswordPolicy } from '@/lib/auth-policy/password-policy-loader';

const STRONG = 'Paarse olifanten dansen op het dak';

function input(overrides: Partial<PasswordFormInput>): PasswordFormInput {
  return { password: '', confirmation: '', context: {}, policy: 'ready', ...overrides };
}

describe('buildPasswordFormState', () => {
  beforeAll(async () => {
    await loadPasswordPolicy();
  });

  it('is neutral and invalid while nothing is typed', () => {
    const state = buildPasswordFormState(input({}));
    expect(state.score).toBeNull();
    expect(state.valid).toBe(false);
    expect(state.checklist.map((item) => item.status)).toEqual(Array(4).fill('neutral'));
  });

  it('is valid for a strong password that matches its confirmation', () => {
    const state = buildPasswordFormState(input({ password: STRONG, confirmation: STRONG }));
    expect(state.valid).toBe(true);
    expect(state.score).toBeGreaterThanOrEqual(3);
    expect(state.checklist.every((item) => item.status === 'pass')).toBe(true);
  });

  it('is invalid when the confirmation differs', () => {
    const state = buildPasswordFormState(input({ password: STRONG, confirmation: `${STRONG}x` }));
    expect(state.matches).toBe(false);
    expect(state.valid).toBe(false);
  });

  it('marks the failing checks and blocks a weak password', () => {
    const state = buildPasswordFormState(input({ password: 'password', confirmation: 'password' }));
    const failing = state.checklist.filter((item) => item.status === 'fail').map((i) => i.problem);
    expect(failing).toEqual(['too_short', 'too_guessable']);
    expect(state.valid).toBe(false);
  });

  it('uses the context for personal info', () => {
    const state = buildPasswordFormState(
      input({
        password: `${STRONG} Anwar`,
        confirmation: `${STRONG} Anwar`,
        context: { firstName: 'Anwar' },
      }),
    );
    expect(state.checklist.find((item) => item.problem === 'contains_personal_info')?.status).toBe(
      'fail',
    );
  });

  it('shows no guessability verdict and no score while the dictionaries load', () => {
    const state = buildPasswordFormState(
      input({ password: STRONG, confirmation: STRONG, policy: 'loading' }),
    );
    expect(state.score).toBeNull();
    expect(state.valid).toBe(false);
    expect(state.checklist.find((item) => item.problem === 'too_guessable')?.status).toBe(
      'neutral',
    );
    expect(state.checklist.find((item) => item.problem === 'too_short')?.status).toBe('pass');
  });

  it('falls back to the basic checks when the dictionaries failed to load', () => {
    const state = buildPasswordFormState(
      input({ password: STRONG, confirmation: STRONG, policy: 'failed' }),
    );
    expect(state.valid).toBe(true);
    expect(state.score).toBeNull();
  });
});
