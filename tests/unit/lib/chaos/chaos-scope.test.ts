import { describe, expect, it } from 'vitest';

import { currentChaosScope, runWithChaosScope } from '@/lib/chaos/chaos-scope';

const ENABLED_ENV = {
  CHAOS_FAULTS_ENABLED: 'true',
  VERCEL_ENV: 'preview',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
};

describe('runWithChaosScope', () => {
  it('exposes the scope inside the callback when enabled', async () => {
    const seen = await runWithChaosScope(
      { organizationId: 'org-1' },
      async () => {
        await Promise.resolve();
        return currentChaosScope();
      },
      ENABLED_ENV as NodeJS.ProcessEnv,
    );

    expect(seen).toEqual({ organizationId: 'org-1' });
  });

  it('has no scope outside the callback', () => {
    expect(currentChaosScope()).toBeUndefined();
  });

  it('runs the callback without a scope when disabled', async () => {
    const seen = await runWithChaosScope({ organizationId: 'org-1' }, () => currentChaosScope(), {
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    } as NodeJS.ProcessEnv);

    expect(seen).toBeUndefined();
  });
});
