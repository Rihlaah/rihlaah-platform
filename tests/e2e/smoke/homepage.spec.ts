import { expect, test } from '@playwright/test';

// Pure HTTP checks — no browser rendering, just API requests.
// Fast smoke test: verifies the server is alive and key routes respond.
//
// Phase 4 TODO: Add smoke checks for authenticated routes using
// stored Playwright session state (auth-state.json).

test.describe('Smoke: application reachability', () => {
  test('GET /login returns 200', async ({ request }) => {
    const response = await request.get('/login');
    expect(response.status()).toBe(200);
  });

  test('GET /api/health returns 200 with status ok', async ({ request }) => {
    const response = await request.get('/api/health');
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.status).toBe('ok');
  });
});
