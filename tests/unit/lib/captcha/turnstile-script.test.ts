// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const TURNSTILE_SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

// The loader caches its promise at module level: a fresh module per test.
async function freshLoader() {
  vi.resetModules();
  return (await import('@/lib/captcha/turnstile-script')).loadTurnstile;
}

function scripts(): HTMLScriptElement[] {
  return [...document.head.querySelectorAll<HTMLScriptElement>('script')];
}

describe('loadTurnstile', () => {
  beforeEach(() => {
    delete window.turnstile;
    document.head.innerHTML = '';
  });
  afterEach(() => vi.restoreAllMocks());

  it('injects the explicit-render script once and resolves with the api', async () => {
    const loadTurnstile = await freshLoader();
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    const first = loadTurnstile();
    const second = loadTurnstile();
    expect(scripts()).toHaveLength(1);
    expect(scripts()[0].src).toBe(TURNSTILE_SCRIPT_URL);
    window.turnstile = api;
    scripts()[0].onload?.(new Event('load'));
    await expect(first).resolves.toBe(api);
    await expect(second).resolves.toBe(api);
  });

  it('rejects when the script is blocked and lets a later call try again', async () => {
    const loadTurnstile = await freshLoader();
    const failed = loadTurnstile();
    scripts()[0].onerror?.(new Event('error'));
    await expect(failed).rejects.toThrow();
    expect(scripts()).toHaveLength(0);
    void loadTurnstile().catch(() => {});
    expect(scripts()).toHaveLength(1);
  });

  it('does not inject anything when the api is already there', async () => {
    const loadTurnstile = await freshLoader();
    const api = { render: vi.fn(), reset: vi.fn(), remove: vi.fn() };
    window.turnstile = api;
    await expect(loadTurnstile()).resolves.toBe(api);
    expect(scripts()).toHaveLength(0);
  });
});
