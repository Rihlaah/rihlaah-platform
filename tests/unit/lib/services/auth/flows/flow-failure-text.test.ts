import { describe, expect, it, vi } from 'vitest';

import { dutchText } from '@/lib/i18n/dutch-text';
import { translatorFor } from '@/lib/i18n/server/translator';
import { unusableLinkKey } from '@/lib/services/auth/flows/auth-flow-messages';
import { failure } from '@/lib/services/auth/flows/auth-function-call';
import { flowFailureText } from '@/lib/services/auth/flows/flow-failure-text';

vi.mock('@/lib/supabase/client', () => ({ supabase: {} }));

// Card #703: a failed flow call is shown in the active language through its
// catalog key; its `message` stays the Dutch text.

describe('flowFailureText', () => {
  it('translates the failure key into the language of the translator', async () => {
    const arabic = await translatorFor('ar', 'auth');

    expect(flowFailureText(arabic, failure('reauth_failed'))).toBe('كلمة المرور غير صحيحة.');
  });

  it('keeps the Dutch message on the failure itself', () => {
    expect(failure('rate_limited').message).toBe(
      'Te veel pogingen. Probeer het over 15 minuten opnieuw.',
    );
  });

  it('uses the key a call names for a code instead of the default one', async () => {
    const english = await translatorFor('en', 'auth');
    const answer = failure('invalid_request', { invalid_request: 'flowErrors.invalidEmail' });

    expect(flowFailureText(english, answer)).toBe('Enter a valid email address.');
  });

  it('falls back to the message of a failure built without a key', () => {
    expect(flowFailureText(dutchText('auth'), { message: 'zelf gebouwd' })).toBe('zelf gebouwd');
  });
});

describe('unusableLinkKey', () => {
  it('names the explanation per link kind and status', () => {
    expect(unusableLinkKey('email-change', 'expired')).toBe('linkProblems.emailChange.expired');
  });

  it('treats a valid status as an invalid link', () => {
    expect(unusableLinkKey('password-reset', 'valid')).toBe('linkProblems.passwordReset.invalid');
  });
});
