import { describe, expect, it, vi } from 'vitest';

// The real template components pull in heavy runtime dependencies (GA hooks,
// a browser Supabase client, next/font loaders) that only work inside a real
// Next.js app. Mocking them by their resolved path keeps this test focused
// on the registry's resolution logic instead of that unrelated machinery.
vi.mock('@/components/booking/templates/DemoTravelBookingPage', () => ({
  default: function DemoTravelBookingPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates/DemoTravelSuccess', () => ({
  default: function DemoTravelSuccessMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates/DemoTravelCancelPage', () => ({
  default: function DemoTravelCancelPageMock() {
    return null;
  },
}));

const { resolveCustomTemplate, resolveCustomSuccessTemplate, resolveCustomCancelTemplate } =
  await import('@/components/booking/templates/TemplateRegistry');

describe('resolveCustomTemplate', () => {
  it('returns null for the basic checkout template key', () => {
    expect(resolveCustomTemplate('basic')).toBeNull();
  });

  it('returns null for a missing key', () => {
    expect(resolveCustomTemplate(null)).toBeNull();
    expect(resolveCustomTemplate(undefined)).toBeNull();
  });

  it('returns null for an unrecognized key (fail-open)', () => {
    expect(resolveCustomTemplate('some-unknown-template')).toBeNull();
  });

  it('returns the registered component for a known custom key', () => {
    expect(resolveCustomTemplate('demo-travel')).not.toBeNull();
  });
});

describe('resolveCustomSuccessTemplate', () => {
  it('returns null for the basic checkout template key', () => {
    expect(resolveCustomSuccessTemplate('basic')).toBeNull();
  });

  it('returns null for a missing key', () => {
    expect(resolveCustomSuccessTemplate(null)).toBeNull();
    expect(resolveCustomSuccessTemplate(undefined)).toBeNull();
  });

  it('returns null for an unrecognized key (fail-open)', () => {
    expect(resolveCustomSuccessTemplate('some-unknown-template')).toBeNull();
  });

  it('returns the DemoTravelSuccess component for the demo-travel key', () => {
    expect(resolveCustomSuccessTemplate('demo-travel')).not.toBeNull();
  });

  it('resolves a different component than the booking-page registry for the same key', () => {
    expect(resolveCustomSuccessTemplate('demo-travel')).not.toBe(
      resolveCustomTemplate('demo-travel'),
    );
  });
});

// Card #270: the booking-failed (/booking/cancel) page's template resolver.
describe('resolveCustomCancelTemplate', () => {
  it('returns null for the basic checkout template key', () => {
    expect(resolveCustomCancelTemplate('basic')).toBeNull();
  });

  it('returns null for a missing key', () => {
    expect(resolveCustomCancelTemplate(null)).toBeNull();
    expect(resolveCustomCancelTemplate(undefined)).toBeNull();
  });

  it('returns null for an unrecognized key (fail-open)', () => {
    expect(resolveCustomCancelTemplate('some-unknown-template')).toBeNull();
  });

  it('returns the DemoTravelCancelPage component for the demo-travel key', () => {
    expect(resolveCustomCancelTemplate('demo-travel')).not.toBeNull();
  });

  it('resolves a different component than the booking-page registry for the same key', () => {
    expect(resolveCustomCancelTemplate('demo-travel')).not.toBe(
      resolveCustomTemplate('demo-travel'),
    );
  });

  it('resolves a different component than the success registry for the same key', () => {
    expect(resolveCustomCancelTemplate('demo-travel')).not.toBe(
      resolveCustomSuccessTemplate('demo-travel'),
    );
  });
});
