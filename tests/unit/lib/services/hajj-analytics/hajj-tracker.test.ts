// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  configureHajjTracker,
  flushHajjEvents,
  resetHajjTrackerForTests,
  trackHajjEvent,
  trackHajjPageView,
  trackHajjStepView,
} from '@/lib/services/hajj-analytics/hajj-tracker';

// Card #687: the queue: batching, the 5 s timer, previews, bad keys.

const mocks = vi.hoisted(() => ({ sendHajjEvents: vi.fn() }));
vi.mock('@/lib/services/hajj-analytics/hajj-event-sender', () => ({
  sendHajjEvents: mocks.sendHajjEvents,
}));

const BATCH_SIZE = 20;
const FLUSH_DELAY_MS = 5000;
const LONG_WAIT_MS = 10_000;

const PAGE = { orgSlug: 'umrah-travel', seasonSlug: '2027', isPreview: false };

function sentBatches() {
  return mocks.sendHajjEvents.mock.calls.map((call) => call[1] as { type: string }[]);
}

beforeEach(() => {
  vi.useFakeTimers();
  mocks.sendHajjEvents.mockReset();
  mocks.sendHajjEvents.mockResolvedValue(undefined);
  resetHajjTrackerForTests();
  configureHajjTracker(PAGE);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('hajj tracker', () => {
  it('sends nothing before the timer and one batch after 5 seconds', () => {
    trackHajjEvent('hero_click', { target: 'register' });
    trackHajjEvent('faq_open', { target: 'q1' });
    vi.advanceTimersByTime(FLUSH_DELAY_MS - 1);
    expect(mocks.sendHajjEvents).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(sentBatches()).toEqual([
      [
        { type: 'hero_click', target: 'register' },
        { type: 'faq_open', target: 'q1' },
      ],
    ]);
  });

  it('flushes at once when 20 events are queued', () => {
    for (let count = 0; count < BATCH_SIZE; count += 1) {
      trackHajjEvent('page_view');
    }
    expect(sentBatches()).toHaveLength(1);
    expect(sentBatches()[0]).toHaveLength(BATCH_SIZE);
    vi.advanceTimersByTime(LONG_WAIT_MS);
    expect(mocks.sendHajjEvents).toHaveBeenCalledTimes(1);
  });

  it('uses the beacon when the page is hidden', () => {
    trackHajjEvent('page_view');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.sendHajjEvents).toHaveBeenCalledWith(expect.anything(), [{ type: 'page_view' }], {
      useBeacon: true,
    });
  });

  it('hands the website host of the organization to the sender', () => {
    configureHajjTracker({ ...PAGE, websiteHost: 'product.celebrityhajj.nl' });
    trackHajjEvent('page_view');
    flushHajjEvents();
    expect(mocks.sendHajjEvents).toHaveBeenCalledWith(
      expect.objectContaining({ websiteHost: 'product.celebrityhajj.nl' }),
      [{ type: 'page_view' }],
      expect.anything(),
    );
  });

  it('sends nothing in a draft preview', () => {
    configureHajjTracker({ ...PAGE, isPreview: true });
    trackHajjPageView();
    trackHajjEvent('hero_click', { target: 'register' });
    vi.advanceTimersByTime(LONG_WAIT_MS);
    flushHajjEvents({ useBeacon: true });
    expect(mocks.sendHajjEvents).not.toHaveBeenCalled();
  });

  it('sends nothing before the tracker is configured', () => {
    resetHajjTrackerForTests();
    trackHajjEvent('page_view');
    vi.advanceTimersByTime(LONG_WAIT_MS);
    expect(mocks.sendHajjEvents).not.toHaveBeenCalled();
  });

  it('records the page view and every step view once', () => {
    trackHajjPageView();
    trackHajjPageView();
    trackHajjStepView('aanmelden');
    trackHajjStepView('aanmelden');
    trackHajjStepView('e-wallet');
    flushHajjEvents();
    expect(sentBatches()[0]).toEqual([
      { type: 'page_view' },
      { type: 'step_view', stepKey: 'aanmelden' },
      { type: 'step_view', stepKey: 'e-wallet' },
    ]);
  });

  it('drops a bad key or target instead of the whole batch', () => {
    trackHajjEvent('step_view', { stepKey: 'Bad Key' });
    trackHajjEvent('faq_open', { target: 'q 1; DROP' });
    flushHajjEvents();
    expect(sentBatches()[0]).toEqual([{ type: 'step_view' }, { type: 'faq_open' }]);
  });

  it('does not throw when the sender does', () => {
    mocks.sendHajjEvents.mockImplementation(() => {
      throw new Error('boom');
    });
    trackHajjEvent('page_view');
    expect(() => flushHajjEvents()).not.toThrow();
  });
});
