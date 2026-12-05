import { describe, expect, it, vi } from 'vitest';

// The real template components pull in heavy runtime dependencies (GA hooks,
// a browser Supabase client, next/font loaders) that only work inside a real
// Next.js app. Mocking them by their resolved path keeps this test focused
// on the registry's resolution logic instead of that unrelated machinery.
vi.mock('@/components/booking/templates/CelebrityHolidaysHadjBookingPage', () => ({
  default: function CelebrityHolidaysHadjBookingPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates/CelebrityHolidaysHadjSuccess', () => ({
  default: function CelebrityHolidaysHadjSuccessMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates/CelebrityHolidaysHadjCancelPage', () => ({
  default: function CelebrityHolidaysHadjCancelPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates/CelebrityHolidaysHadjNotFound', () => ({
  default: function CelebrityHolidaysHadjNotFoundMock() {
    return null;
  },
}));

// The Hajj skin uses the Metropolis next/font loader.
vi.mock('@/components/booking/templates/MetropolisFont', () => ({
  metropolis: { className: 'metropolis-mock' },
}));

// The demotravel.nl template's pages (they load next/font/google fonts).
vi.mock('@/components/booking/templates-demo-travels/DemoTravelsNotFoundPage', () => ({
  default: function DemoTravelsNotFoundPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates-demo-travels/DemoTravelsBookingPage', () => ({
  default: function DemoTravelsBookingPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates-demo-travels/DemoTravelsSuccessPage', () => ({
  default: function DemoTravelsSuccessPageMock() {
    return null;
  },
}));
vi.mock('@/components/booking/templates-demo-travels/DemoTravelsCancelPage', () => ({
  default: function DemoTravelsCancelPageMock() {
    return null;
  },
}));

const {
  resolveCustomTemplate,
  resolveCustomSuccessTemplate,
  resolveCustomCancelTemplate,
  resolveCustomNotFoundTemplate,
} = await import('@/components/booking/templates/TemplateRegistry');
const { default: CelebrityHolidaysHadjNotFound } =
  await import('@/components/booking/templates/CelebrityHolidaysHadjNotFound');
const { default: CelebrityHolidaysHadjBookingPage } =
  await import('@/components/booking/templates/CelebrityHolidaysHadjBookingPage');
const { default: CelebrityHolidaysHadjSuccess } =
  await import('@/components/booking/templates/CelebrityHolidaysHadjSuccess');
const { default: CelebrityHolidaysHadjCancelPage } =
  await import('@/components/booking/templates/CelebrityHolidaysHadjCancelPage');
const { default: DemoTravelsNotFoundPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsNotFoundPage');
const { default: DemoTravelsBookingPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsBookingPage');
const { default: DemoTravelsSuccessPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsSuccessPage');
const { default: DemoTravelsCancelPage } =
  await import('@/components/booking/templates-demo-travels/DemoTravelsCancelPage');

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
    expect(resolveCustomTemplate('celebrity-holidays-hadj')).not.toBeNull();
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

  it('returns the CelebrityHolidaysHadjSuccess component for the celebrity-holidays-hadj key', () => {
    expect(resolveCustomSuccessTemplate('celebrity-holidays-hadj')).not.toBeNull();
  });

  it('resolves a different component than the booking-page registry for the same key', () => {
    expect(resolveCustomSuccessTemplate('celebrity-holidays-hadj')).not.toBe(
      resolveCustomTemplate('celebrity-holidays-hadj'),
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

  it('returns the CelebrityHolidaysHadjCancelPage component for the celebrity-holidays-hadj key', () => {
    expect(resolveCustomCancelTemplate('celebrity-holidays-hadj')).not.toBeNull();
  });

  it('resolves a different component than the booking-page registry for the same key', () => {
    expect(resolveCustomCancelTemplate('celebrity-holidays-hadj')).not.toBe(
      resolveCustomTemplate('celebrity-holidays-hadj'),
    );
  });

  it('resolves a different component than the success registry for the same key', () => {
    expect(resolveCustomCancelTemplate('celebrity-holidays-hadj')).not.toBe(
      resolveCustomSuccessTemplate('celebrity-holidays-hadj'),
    );
  });
});

// The demotravel.nl look ('demo-travels') next to the Celebrity Holidays Hadj look
// ('celebrity-holidays-hadj'): one character apart, so both directions are pinned down.
describe('demo-travels template registration', () => {
  it('resolves the Demo Travels booking, success and cancel pages', () => {
    expect(resolveCustomTemplate('demo-travels')).toBe(DemoTravelsBookingPage);
    expect(resolveCustomSuccessTemplate('demo-travels')).toBe(DemoTravelsSuccessPage);
    expect(resolveCustomCancelTemplate('demo-travels')).toBe(DemoTravelsCancelPage);
  });

  it('keeps celebrity-holidays-hadj on the CelebrityHolidaysHadj* pages (regression)', () => {
    expect(resolveCustomTemplate('celebrity-holidays-hadj')).toBe(CelebrityHolidaysHadjBookingPage);
    expect(resolveCustomSuccessTemplate('celebrity-holidays-hadj')).toBe(
      CelebrityHolidaysHadjSuccess,
    );
    expect(resolveCustomCancelTemplate('celebrity-holidays-hadj')).toBe(
      CelebrityHolidaysHadjCancelPage,
    );
  });

  it('keeps basic and unknown keys on the default pages', () => {
    for (const key of ['basic', 'demo-travels-unknown', null]) {
      expect(resolveCustomTemplate(key)).toBeNull();
      expect(resolveCustomSuccessTemplate(key)).toBeNull();
      expect(resolveCustomCancelTemplate(key)).toBeNull();
    }
  });
});

// Card #558: the booking 404 page's template resolver.
describe('resolveCustomNotFoundTemplate', () => {
  it('returns null for a missing, basic or unrecognized key (fail-open)', () => {
    for (const key of [null, undefined, 'basic', 'some-unknown-template']) {
      expect(resolveCustomNotFoundTemplate(key)).toBeNull();
    }
  });

  it('returns the Celebrity Holidays Hadj 404 for the celebrity-holidays-hadj key', () => {
    expect(resolveCustomNotFoundTemplate('celebrity-holidays-hadj')).toBe(
      CelebrityHolidaysHadjNotFound,
    );
  });

  it('returns the demotravel.nl 404 for the demo-travels key', () => {
    expect(resolveCustomNotFoundTemplate('demo-travels')).toBe(DemoTravelsNotFoundPage);
  });
});

// TEMPORARY: remove together with normalizeCheckoutTemplateKey once the
// migration renaming 'demo-travel' has run on all envs.
describe('legacy demo-travel key alias', () => {
  it('resolves the stored legacy key to the Celebrity Holidays Hadj pages', () => {
    expect(resolveCustomTemplate('demo-travel')).toBe(CelebrityHolidaysHadjBookingPage);
    expect(resolveCustomSuccessTemplate('demo-travel')).toBe(CelebrityHolidaysHadjSuccess);
    expect(resolveCustomCancelTemplate('demo-travel')).toBe(CelebrityHolidaysHadjCancelPage);
    expect(resolveCustomNotFoundTemplate('demo-travel')).toBe(CelebrityHolidaysHadjNotFound);
  });

  it('does not turn the legacy key into the Demo Travels pages', () => {
    expect(resolveCustomTemplate('demo-travel')).not.toBe(DemoTravelsBookingPage);
  });
});
