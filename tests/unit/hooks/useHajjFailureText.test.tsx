import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useHajjFailureText } from '@/hooks/useHajjFailureText';

import { intlWrapper } from '../../stubs/intl-wrapper';

// Card #703: a failed send or upload names a sentence of the page itself; the answer of the server
// is already in the language of the request and passes through unchanged.

const NETWORK = {
  nl: 'Er is geen verbinding. Controleer je internet en probeer het opnieuw.',
  en: 'There is no connection. Check your internet and try again.',
  ar: 'لا يوجد اتصال. يرجى التحقق من الإنترنت والمحاولة مرة أخرى.',
} as const;

describe('useHajjFailureText', () => {
  it.each(['nl', 'en', 'ar'] as const)(
    '%s: writes the page sentence of a failure without an answer',
    async (locale) => {
      const { result } = renderHook(() => useHajjFailureText(), {
        wrapper: await intlWrapper(locale),
      });

      expect(result.current({ message: '', fallback: 'network' })).toBe(NETWORK[locale]);
    },
  );

  it.each(['nl', 'en', 'ar'] as const)(
    '%s: passes the answer of the server through',
    async (locale) => {
      const { result } = renderHook(() => useHajjFailureText(), {
        wrapper: await intlWrapper(locale),
      });

      expect(result.current({ message: 'Server sentence' })).toBe('Server sentence');
    },
  );
});
