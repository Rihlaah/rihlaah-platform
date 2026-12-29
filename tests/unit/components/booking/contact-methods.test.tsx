import { describe, expect, it } from 'vitest';

import ContactMethods from '@/components/booking/ContactMethods';

import { intlRenderers } from '../../../stubs/intl-render';

const { render } = intlRenderers();

function textOf(email: string | null, phone: string | null): string {
  const { container } = render(
    <p>
      <ContactMethods email={email} phone={phone} />
    </p>,
  );
  return container.textContent ?? '';
}

describe('ContactMethods', () => {
  it('lists e-mail and phone joined by "of"', () => {
    expect(textOf('info@example.nl', '0201234567')).toBe(
      'mailen op info@example.nl of bellen op 0201234567',
    );
  });

  it('hides the phone sentence when the organization has no phone', () => {
    expect(textOf('info@example.nl', null)).toBe('mailen op info@example.nl');
  });

  it('hides the e-mail sentence when the organization has no e-mail', () => {
    expect(textOf(null, '0201234567')).toBe('bellen op 0201234567');
  });

  it('renders nothing when neither is known', () => {
    expect(textOf(null, null)).toBe('');
  });
});
