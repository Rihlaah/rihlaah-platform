import { describe, expect, it } from 'vitest';

import { NUSUK_MESSAGES, translateNusukMessage } from '@/lib/hajj-photo/nusuk-messages';
import { NUSUK_PDF_MESSAGE, NUSUK_TOO_HEAVY_MESSAGE } from '@/lib/hajj-photo/nusuk-photo-rules';
import { dutchText } from '@/lib/i18n/dutch-text';
import { translatorFor } from '@/lib/i18n/server/translator';

// Card #703: the Dutch constants of the Nusuk refusals stay what the tool and the tests compare with;
// the catalog holds the same Dutch text and the other languages.

describe('NUSUK_MESSAGES', () => {
  it.each(NUSUK_MESSAGES.map((message) => [message.key, message]))(
    'has the Dutch constant of %s word for word in the nl catalog',
    (_key, message) => {
      const dutch = dutchText('hajj.public')(`nusuk.messages.${message.key}`, message.values);
      expect(dutch).toBe(message.dutch);
    },
  );

  it('lists every message once', () => {
    const keys = NUSUK_MESSAGES.map((message) => message.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(new Set(NUSUK_MESSAGES.map((message) => message.dutch)).size).toBe(keys.length);
  });
});

describe('translateNusukMessage', () => {
  it('shows a known message in the language of the translator', async () => {
    const english = await translatorFor('en', 'hajj.public');
    const arabic = await translatorFor('ar', 'hajj.public');
    expect(translateNusukMessage(NUSUK_TOO_HEAVY_MESSAGE, english)).toBe(
      'The file is larger than 1 MB.',
    );
    expect(translateNusukMessage(NUSUK_PDF_MESSAGE, arabic)).toContain('PDF');
  });

  it('keeps the Dutch text in Dutch and passes an unknown text through', async () => {
    const dutch = await translatorFor('nl', 'hajj.public');
    expect(translateNusukMessage(NUSUK_PDF_MESSAGE, dutch)).toBe(NUSUK_PDF_MESSAGE);
    expect(translateNusukMessage('Nusuk says no.', dutch)).toBe('Nusuk says no.');
  });
});
