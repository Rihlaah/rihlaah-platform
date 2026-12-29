import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PUBLIC_PAGE_CONTEXT_HEADER } from '@/lib/i18n/public-page-context';

// Card #703: the language switcher is offered on a default public page and
// never on a page of an organisation's own template.

const headerValue = vi.hoisted(() => ({ current: null as string | null }));
const readPublicPageLocaleFacts = vi.hoisted(() => vi.fn());

vi.mock('next/headers', () => ({
  headers: async () => ({
    get: (name: string) => (name === PUBLIC_PAGE_CONTEXT_HEADER ? headerValue.current : null),
  }),
}));
vi.mock('@/lib/i18n/server/public-page-locale', () => ({ readPublicPageLocaleFacts }));

const { isLanguageChoiceOffered } = await import('@/lib/i18n/server/language-choice');

describe('isLanguageChoiceOffered', () => {
  beforeEach(() => {
    readPublicPageLocaleFacts.mockReset();
    headerValue.current = 'booking-page:demo';
  });

  it('is offered on a default public page', async () => {
    readPublicPageLocaleFacts.mockResolvedValue({ forceDutch: false, organizationDefault: null });
    await expect(isLanguageChoiceOffered()).resolves.toBe(true);
    expect(readPublicPageLocaleFacts).toHaveBeenCalledWith('booking-page:demo');
  });

  it('is not offered on a page of an own template', async () => {
    readPublicPageLocaleFacts.mockResolvedValue({ forceDutch: true, organizationDefault: 'en' });
    await expect(isLanguageChoiceOffered()).resolves.toBe(false);
  });

  it('is offered when the request is no public page at all', async () => {
    headerValue.current = null;
    readPublicPageLocaleFacts.mockResolvedValue({ forceDutch: false, organizationDefault: null });
    await expect(isLanguageChoiceOffered()).resolves.toBe(true);
  });
});
