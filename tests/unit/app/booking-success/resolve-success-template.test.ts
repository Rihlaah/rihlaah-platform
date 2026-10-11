import { afterEach, describe, expect, it, vi } from 'vitest';

// Importing the page module (even for a single named export) runs its
// top-level `Roboto({...})` call, which needs Next's font-loader bundler
// transform — not present when Vitest imports the file directly.
vi.mock('next/font/google', () => ({
  Roboto: () => ({ className: 'roboto-mock', variable: '--font-roboto' }),
}));

// BookingSuccessTracker -> useBookingAnalytics -> actions/analytics.ts
// creates a browser Supabase client at module scope, which throws outside a
// real Next.js app without NEXT_PUBLIC_SUPABASE_* env vars.
vi.mock('@/lib/supabase/client', () => ({
  supabase: {},
}));

const fetchCheckoutTemplateMock = vi.fn();
vi.mock('@/lib/services/booking/checkout-template-resolver', () => ({
  fetchCheckoutTemplate: (...args: unknown[]) => fetchCheckoutTemplateMock(...args),
}));

const resolveCustomSuccessTemplateMock = vi.fn();
vi.mock('@/components/booking/templates/TemplateRegistry', () => ({
  resolveCustomSuccessTemplate: (...args: unknown[]) => resolveCustomSuccessTemplateMock(...args),
}));

// Imported once (not per test / without vi.resetModules()): the mocks above
// are static for the whole file, so there is no need to re-transform this
// heavy page module for every `it` block.
const { resolveSuccessTemplate } =
  await import('@/app/(public)/booking/success/BookingSuccessPage');

afterEach(() => {
  vi.clearAllMocks();
});

describe('TC-EDGE-09: BookingSuccessPage custom template resolution', () => {
  it('fetches the stored checkout template when no preview override is given', async () => {
    fetchCheckoutTemplateMock.mockResolvedValue('demo-travel');
    resolveCustomSuccessTemplateMock.mockReturnValue('demo-travel-component');

    const result = await resolveSuccessTemplate('org-1', undefined);

    expect(fetchCheckoutTemplateMock).toHaveBeenCalledWith('org-1');
    expect(resolveCustomSuccessTemplateMock).toHaveBeenCalledWith('demo-travel');
    expect(result).toBe('demo-travel-component');
  });

  it('prefers the ?checkout_template= preview override and skips the DB lookup', async () => {
    resolveCustomSuccessTemplateMock.mockReturnValue('demo-travel-component');

    const result = await resolveSuccessTemplate('org-1', 'demo-travel');

    expect(fetchCheckoutTemplateMock).not.toHaveBeenCalled();
    expect(resolveCustomSuccessTemplateMock).toHaveBeenCalledWith('demo-travel');
    expect(result).toBe('demo-travel-component');
  });

  it('returns null when the registry fails open (basic, missing, or unknown key)', async () => {
    fetchCheckoutTemplateMock.mockResolvedValue('basic');
    resolveCustomSuccessTemplateMock.mockReturnValue(null);

    const result = await resolveSuccessTemplate('org-1', undefined);

    expect(result).toBeNull();
  });
});
