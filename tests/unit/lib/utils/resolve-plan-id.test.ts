import { describe, expect, it } from 'vitest';

import { resolvePlanId } from '@/lib/utils/resolve-plan-id';

const PLAN_UUID = '3f2b8a50-1c1e-4a55-9b0e-0a1b2c3d4e5f';
const OTHER_UUID = '7a9c1d20-5b6e-4f10-8c3d-1e2f3a4b5c6d';

describe('resolvePlanId', () => {
  it('prefers the subscription plan id', () => {
    expect(resolvePlanId(PLAN_UUID, OTHER_UUID)).toBe(PLAN_UUID);
  });

  it('never returns the legacy label "basic"', () => {
    expect(resolvePlanId(null, 'basic')).toBeNull();
    expect(resolvePlanId(undefined, undefined)).toBeNull();
  });

  it('falls back to a legacy value that is a real uuid', () => {
    expect(resolvePlanId(null, OTHER_UUID)).toBe(OTHER_UUID);
  });
});
