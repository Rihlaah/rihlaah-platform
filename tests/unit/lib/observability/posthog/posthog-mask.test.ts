import { describe, expect, it } from 'vitest';

import {
  maskPersonalAttribute,
  quotesDocumentNumber,
} from '@/lib/observability/posthog/posthog-mask';
import { buildPosthogOptions } from '@/lib/observability/posthog/posthog-options';

describe('maskPersonalAttribute', () => {
  it.each(['aria-label', 'aria-description', 'title', 'alt'])(
    'masks the text of %s, which can name a person',
    (name) => {
      expect(maskPersonalAttribute(name, 'Fatima Testpersoon')).toBe('***');
    },
  );

  it.each(['mailto:fatima@example.com', 'tel:+31600000000', 'https://wa.me/31600000000'])(
    'masks the contact link %s',
    (href) => {
      expect(maskPersonalAttribute('href', href)).toBe('***');
    },
  );

  it.each([
    ['href', '/dashboard/organisator/pelgrims'],
    ['class', 'text-red-600'],
    ['role', 'alert'],
    ['aria-invalid', 'true'],
  ])('keeps %s=%s, which the replay needs', (name, value) => {
    expect(maskPersonalAttribute(name, value)).toBe(value);
  });

  it('is part of the recording options, without recorded bodies or headers', () => {
    const recording = buildPosthogOptions('prod').session_recording;

    expect(recording?.maskAttributeFn).toBe(maskPersonalAttribute);
    expect(recording?.recordBody).toBe(false);
    expect(recording?.recordHeaders).toBe(false);
  });
});

describe('quotesDocumentNumber', () => {
  it.each([
    'Het paspoortnummer NP1234AB9 van Fatima is al gebruikt',
    'Passport 123456789 is in use',
  ])('finds the passport number in "%s"', (message) => {
    expect(quotesDocumentNumber(message)).toBe(true);
  });

  it.each(['Vul een geldig paspoortnummer in', 'Vul minimaal 10 cijfers in', 'Fout 409 in 2027'])(
    'leaves "%s" readable',
    (message) => {
      expect(quotesDocumentNumber(message)).toBe(false);
    },
  );
});
