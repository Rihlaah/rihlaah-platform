import { describe, expect, it } from 'vitest';

import { withFunctionRegion } from '@/lib/supabase/function-region';

const BASE = 'https://project.supabase.co/functions/v1/some-function';

describe('withFunctionRegion', () => {
  it('appends the param with ? when there is no query string', () => {
    expect(withFunctionRegion(BASE)).toBe(`${BASE}?forceFunctionRegion=eu-central-1`);
  });

  it('appends the param with & when a query string exists', () => {
    expect(withFunctionRegion(`${BASE}?trip_id=1`)).toBe(
      `${BASE}?trip_id=1&forceFunctionRegion=eu-central-1`,
    );
  });

  it('is idempotent when the param is already present', () => {
    const pinned = withFunctionRegion(`${BASE}?trip_id=1`);
    expect(withFunctionRegion(pinned)).toBe(pinned);
  });
});
