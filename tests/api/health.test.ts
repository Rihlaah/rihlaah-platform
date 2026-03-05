import { describe, expect, it } from 'vitest';

import { GET } from '@/app/api/health/route';

// Phase 4 TODO: Add tests that mock Supabase and assert real health data
// (e.g., DB connectivity check, edge function status).

describe('GET /api/health', () => {
  it('returns HTTP 200', async () => {
    const response = await GET();
    expect(response.status).toBe(200);
  });

  it('returns JSON body with status ok', async () => {
    const response = await GET();
    const body = await response.json();
    expect(body).toEqual({ status: 'ok' });
  });
});
