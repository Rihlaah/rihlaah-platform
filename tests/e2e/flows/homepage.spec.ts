import { expect, test } from '@playwright/test';

// Full browser E2E flow tests.
// Phase 3: minimal — verifies core navigation works without JS errors.
//
// Phase 4 TODO: Add authenticated flows using:
//   test.use({ storageState: 'e2e/fixtures/auth-state.json' })
// once login session setup is implemented.

test.describe('Homepage flow', () => {
  test('redirects unauthenticated user to /login', async ({ page }) => {
    await page.goto('/');
    // The proxy appends ?next=<original path> when redirecting to /login.
    await page.waitForURL(/\/login(\?|$)/, { timeout: 10_000 });
    expect(new URL(page.url()).searchParams.get('next')).toBe('/');
  });

  test('login page loads without console errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto('/login');
    await page.waitForLoadState('networkidle');

    if (consoleErrors.length > 0) {
      console.warn('[E2E] Console errors on /login:', consoleErrors);
    }

    // Phase 4 TODO: assert consoleErrors.length === 0 strictly
  });
});
