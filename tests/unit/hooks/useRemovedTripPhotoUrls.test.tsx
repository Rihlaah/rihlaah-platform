import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { useRemovedTripPhotoUrls } from '@/hooks/useRemovedTripPhotoUrls';

// Card #757: the page remembers which cover and gallery photos the organizer
// removed during an edit. Nothing is deleted until the save has succeeded, so
// cancelling an edit must forget them.

describe('useRemovedTripPhotoUrls', () => {
  it('remembers each removed photo once, in the order it was removed', () => {
    const { result } = renderHook(() => useRemovedTripPhotoUrls());

    act(() => {
      result.current.remember('b.jpg');
      result.current.remember('a.jpg');
      result.current.remember('b.jpg');
    });

    expect(result.current.take()).toEqual(['b.jpg', 'a.jpg']);
  });

  it('hands over what it remembers once and then starts empty', () => {
    const { result } = renderHook(() => useRemovedTripPhotoUrls());
    act(() => result.current.remember('a.jpg'));

    expect(result.current.take()).toEqual(['a.jpg']);
    expect(result.current.take()).toEqual([]);
  });

  it('forgets everything when the edit is cancelled', () => {
    const { result } = renderHook(() => useRemovedTripPhotoUrls());
    act(() => result.current.remember('a.jpg'));

    act(() => result.current.forget());

    expect(result.current.take()).toEqual([]);
  });

  it('keeps the same functions between renders, so an effect can depend on them', () => {
    const { result, rerender } = renderHook(() => useRemovedTripPhotoUrls());
    const first = result.current;

    rerender();

    expect(result.current.remember).toBe(first.remember);
    expect(result.current.forget).toBe(first.forget);
    expect(result.current.take).toBe(first.take);
  });
});
