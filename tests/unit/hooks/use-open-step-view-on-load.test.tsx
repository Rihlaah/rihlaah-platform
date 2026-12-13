// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useOpenStepViewOnLoad } from '@/hooks/useOpenStepViewOnLoad';

// Card #687: the step open on page load is viewed when its card first scrolls into view.

const mocks = vi.hoisted(() => ({ trackHajjStepView: vi.fn() }));
vi.mock('@/lib/services/hajj-analytics/hajj-tracker', () => ({
  trackHajjStepView: mocks.trackHajjStepView,
}));

type ObserverCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;
const observers: { callback: ObserverCallback; disconnect: ReturnType<typeof vi.fn> }[] = [];

const WINDOW_HEIGHT = 800;

class FakeIntersectionObserver {
  disconnect = vi.fn();
  observe = vi.fn();
  constructor(callback: ObserverCallback) {
    observers.push({ callback, disconnect: this.disconnect });
  }
}

const card = { current: document.createElement('div') };

beforeEach(() => {
  observers.length = 0;
  mocks.trackHajjStepView.mockReset();
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function intersect(ratio: number, visibleHeight = 0) {
  observers.at(-1)?.callback([
    {
      isIntersecting: ratio > 0,
      intersectionRatio: ratio,
      intersectionRect: { height: visibleHeight } as DOMRectReadOnly,
      rootBounds: { height: WINDOW_HEIGHT } as DOMRectReadOnly,
    },
  ]);
}

describe('useOpenStepViewOnLoad', () => {
  it('sends nothing before the card is visible and one view after, then disconnects', () => {
    renderHook(() => useOpenStepViewOnLoad('aanmelden', true, card));
    expect(mocks.trackHajjStepView).not.toHaveBeenCalled();
    intersect(0.1);
    expect(mocks.trackHajjStepView).not.toHaveBeenCalled();
    intersect(0.4);
    intersect(0.9);
    expect(mocks.trackHajjStepView).toHaveBeenCalledTimes(1);
    expect(mocks.trackHajjStepView).toHaveBeenCalledWith('aanmelden');
    expect(observers[0]?.disconnect).toHaveBeenCalled();
  });

  it('counts a tall card when a third of the window shows it', () => {
    renderHook(() => useOpenStepViewOnLoad('aanmelden', true, card));
    intersect(0.1, WINDOW_HEIGHT * 0.4);
    expect(mocks.trackHajjStepView).toHaveBeenCalledWith('aanmelden');
  });

  it('observes nothing before the progress is restored', () => {
    renderHook(() => useOpenStepViewOnLoad('aanmelden', false, card));
    expect(observers).toHaveLength(0);
  });

  it('sends nothing without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderHook(() => useOpenStepViewOnLoad('aanmelden', true, card));
    expect(mocks.trackHajjStepView).not.toHaveBeenCalled();
  });

  it('does not report the load step when the visitor moved to another step first', () => {
    const { rerender } = renderHook(({ stepKey }) => useOpenStepViewOnLoad(stepKey, true, card), {
      initialProps: { stepKey: 'aanmelden' },
    });
    rerender({ stepKey: 'e-wallet' });
    expect(observers[0]?.disconnect).toHaveBeenCalled();
    expect(observers).toHaveLength(1);
    expect(mocks.trackHajjStepView).not.toHaveBeenCalled();
  });
});
