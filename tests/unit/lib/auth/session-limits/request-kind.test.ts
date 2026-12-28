import { describe, expect, it } from 'vitest';

import {
  isLimitedRequest,
  isPageNavigation,
  isPrefetchRequest,
  usesBearerToken,
} from '@/lib/auth/session-limits/request-kind';

function requestOf(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return { method, pathname: path, headers: new Headers(headers) };
}

describe('isPrefetchRequest', () => {
  it('recognises the Next.js and browser prefetch headers', () => {
    expect(isPrefetchRequest(requestOf('/dashboard', { 'next-router-prefetch': '1' }))).toBe(true);
    expect(isPrefetchRequest(requestOf('/dashboard', { purpose: 'prefetch' }))).toBe(true);
    expect(
      isPrefetchRequest(requestOf('/dashboard', { 'sec-purpose': 'prefetch;prerender' })),
    ).toBe(true);
    expect(isPrefetchRequest(requestOf('/dashboard'))).toBe(false);
  });
});

describe('isLimitedRequest', () => {
  it('exempts bearer-token callers and prefetches', () => {
    expect(usesBearerToken(requestOf('/api/x', { authorization: 'Bearer abc' }))).toBe(true);
    expect(isLimitedRequest(requestOf('/api/x', { authorization: 'Bearer abc' }))).toBe(false);
    expect(isLimitedRequest(requestOf('/dashboard', { 'next-router-prefetch': '1' }))).toBe(false);
    expect(isLimitedRequest(requestOf('/dashboard'))).toBe(true);
  });
});

describe('isPageNavigation', () => {
  it('counts a plain page GET, including a client-side RSC navigation', () => {
    expect(isPageNavigation(requestOf('/dashboard'))).toBe(true);
    expect(isPageNavigation(requestOf('/dashboard', { rsc: '1' }))).toBe(true);
  });

  it('does not count API calls, server actions, prefetches or writes', () => {
    expect(isPageNavigation(requestOf('/api/trips'))).toBe(false);
    expect(isPageNavigation(requestOf('/dashboard', { 'next-action': 'abc' }, 'POST'))).toBe(false);
    expect(isPageNavigation(requestOf('/dashboard', { 'next-router-prefetch': '1' }))).toBe(false);
    expect(isPageNavigation(requestOf('/dashboard', {}, 'POST'))).toBe(false);
  });
});
